import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/**
 * Deployment config (infra/config/<stage>.json). The ONLY place a domain may appear:
 * code never hard-codes one. Used by the CDK app and every deploy/ops script.
 */

const CONFIG_DIR = dirname(fileURLToPath(import.meta.url));

/** Lower-case DNS name such as vichitraink.com or admin.vichitraink.com. */
const HOSTNAME = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const CERT_ARN = /^arn:aws:acm:us-east-1:\d{12}:certificate\/[0-9a-f-]{36}$/;

const Hostname = z.union([
  z.string().regex(HOSTNAME, 'Use a lower-case host name like example.com'),
  z.literal(''),
]);

/** https origin without a path, e.g. https://admin.example.com */
const HttpsOrigin = z
  .string()
  .regex(
    /^https:\/\/[a-z0-9.-]+(:\d{2,5})?$/,
    'Use an https:// origin without a path or trailing slash',
  );

export const DomainConfig = z.object({
  /** false until a domain is bought; the site then runs on *.cloudfront.net (noindex). */
  enabled: z.boolean(),
  apex: Hostname,
  adminHost: Hostname,
  /** us-east-1 ACM certificate (from `npm run deploy:infra -- --cert`). */
  certificateArn: z.union([
    z.string().regex(CERT_ARN, 'Must be an ACM certificate ARN in us-east-1'),
    z.literal(''),
  ]),
  /** true: the Route 53 hosted zone `hostedZoneId` (named after `apex`) validates the cert and gets alias records. */
  useRoute53: z.boolean(),
  hostedZoneId: z.union([
    z.string().regex(/^Z[A-Z0-9]{4,32}$/, 'Route 53 hosted zone ids look like Z0123456789ABC'),
    z.literal(''),
  ]),
});

export const InfraConfig = z
  .object({
    stage: z.string().regex(/^[a-z][a-z0-9]{1,11}$/, 'stage: 2–12 lower-case letters/digits'),
    /** Empty → CDK_DEFAULT_ACCOUNT (the account of the credentials in use). */
    account: z.union([z.string().regex(/^\d{12}$/, 'account: 12 digits'), z.literal('')]),
    region: z.string().regex(/^[a-z]{2}(-[a-z]+)+-\d$/, 'region: e.g. ap-south-1'),
    /** Random suffix that makes the global S3 bucket names unique. Never change it after the first deploy. */
    nameSuffix: z.string().regex(/^[a-z0-9]{6}$/, 'nameSuffix: 6 lower-case letters/digits'),
    /** Cost alerts go here. Required to synthesize (checked by the stack, not here, so ops scripts still load). */
    budgetEmail: z.union([z.email('budgetEmail: invalid email'), z.literal('')]),
    budgetUsd: z.number().positive().max(10_000),
    domain: DomainConfig,
    /** Extra origins allowed to call the content bucket from a browser (CORS). https only. */
    extraAdminOrigins: z.array(HttpsOrigin).max(5),
    contentNoncurrentDays: z.int().min(1).max(3650),
    contentNoncurrentKeep: z.int().min(1).max(100),
    mediaNoncurrentDays: z.int().min(1).max(3650),
    refreshTokenDays: z.int().min(1).max(3650),
  })
  .strict()
  .superRefine((c, ctx) => {
    const d = c.domain;
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message });
    if (d.enabled) {
      if (!d.apex) issue(['domain', 'apex'], 'domain.enabled is true but domain.apex is empty');
      if (!d.adminHost)
        issue(['domain', 'adminHost'], 'domain.enabled is true but domain.adminHost is empty');
      if (d.adminHost && (d.adminHost === d.apex || d.adminHost === `www.${d.apex}`))
        issue(['domain', 'adminHost'], 'adminHost must differ from the apex and www hosts');
      if (d.apex.startsWith('www.')) issue(['domain', 'apex'], 'apex must not start with www.');
      if (d.useRoute53) {
        if (!d.hostedZoneId)
          issue(['domain', 'hostedZoneId'], 'useRoute53 is true but hostedZoneId is empty');
        if (d.adminHost && d.apex && !d.adminHost.endsWith(`.${d.apex}`))
          issue(['domain', 'adminHost'], 'With useRoute53, adminHost must be inside the apex zone');
      }
    }
    if (c.stage === 'prod')
      c.extraAdminOrigins.forEach((o, i) => {
        if (/^https:\/\/(localhost|127\.|\[::1\])/.test(o))
          issue(['extraAdminOrigins', i], 'No localhost origins on prod');
      });
  });

export type InfraConfig = z.infer<typeof InfraConfig>;
export type InfraConfigInput = z.input<typeof InfraConfig>;

export interface LoadConfigOptions {
  /** Defaults to process.env. VICHITRA_BUDGET_EMAIL overrides budgetEmail (CI / synth checks). */
  env?: Record<string, string | undefined>;
  /** Directory holding <stage>.json (tests). */
  dir?: string;
}

/** Validate a config object; throws one readable error listing every problem. */
export function parseConfig(raw: unknown, source = 'config'): InfraConfig {
  const result = InfraConfig.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map(
      (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
    );
    throw new Error(`Invalid ${source}:\n${lines.join('\n')}`);
  }
  return result.data;
}

/** Read and validate infra/config/<stage>.json. */
export function loadConfig(stage = 'prod', options: LoadConfigOptions = {}): InfraConfig {
  if (!/^[a-z][a-z0-9]{1,11}$/.test(stage)) throw new Error(`Invalid stage name "${stage}"`);
  const file = join(options.dir ?? CONFIG_DIR, `${stage}.json`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`Cannot read ${file}: ${(e as Error).message}`);
  }
  const config = parseConfig(raw, `infra/config/${stage}.json`);
  if (config.stage !== stage)
    throw new Error(`infra/config/${stage}.json has stage "${config.stage}"`);
  const envEmail = (options.env ?? process.env).VICHITRA_BUDGET_EMAIL?.trim();
  return envEmail
    ? parseConfig({ ...config, budgetEmail: envEmail }, 'VICHITRA_BUDGET_EMAIL')
    : config;
}

/** CloudFormation stack names. */
export const mainStackName = (c: Pick<InfraConfig, 'stage'>) => `Vichitra-${c.stage}`;
export const certStackName = (c: Pick<InfraConfig, 'stage'>) => `Vichitra-${c.stage}-cert`;

/** CloudFront certificates must live in us-east-1. */
export const CERT_REGION = 'us-east-1';

export type BucketRole = 'site' | 'admin' | 'content';

/** Globally unique bucket name, e.g. vichitra-prod-content-gosfgz. Derived from config literals only. */
export const bucketName = (c: Pick<InfraConfig, 'stage' | 'nameSuffix'>, role: BucketRole) =>
  `vichitra-${c.stage}-${role}-${c.nameSuffix}`;

/** Virtual-hosted S3 endpoint the admin's SDK calls (CORS/CSP). Built from literals to avoid CFN cycles. */
export const contentBucketHost = (c: Pick<InfraConfig, 'stage' | 'nameSuffix' | 'region'>) =>
  `${bucketName(c, 'content')}.s3.${c.region}.amazonaws.com`;

/** Hosts the public site answers on when a domain is enabled. */
export const siteHosts = (c: Pick<InfraConfig, 'domain'>) =>
  c.domain.enabled ? [c.domain.apex, `www.${c.domain.apex}`] : [];
