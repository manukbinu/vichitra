import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { parseConfig, type InfraConfig, type InfraConfigInput } from '../config/load-config.ts';
import { addStacks } from '../lib/app.ts';

/** A valid config independent of infra/config/prod.json (which the owner edits). */
export const BASE_CONFIG: InfraConfigInput = {
  stage: 'prod',
  account: '',
  region: 'ap-south-1',
  nameSuffix: 'abc123',
  budgetEmail: 'alerts@example.com',
  budgetUsd: 5,
  domain: {
    enabled: false,
    apex: '',
    adminHost: '',
    certificateArn: '',
    useRoute53: false,
    hostedZoneId: '',
  },
  extraAdminOrigins: [],
  contentNoncurrentDays: 365,
  contentNoncurrentKeep: 30,
  mediaNoncurrentDays: 90,
  refreshTokenDays: 30,
};

export const TEST_ACCOUNT = '123456789012';
export const CERT_ARN = `arn:aws:acm:us-east-1:${TEST_ACCOUNT}:certificate/12345678-1234-1234-1234-123456789012`;

export const DOMAIN_CONFIG: InfraConfigInput = {
  ...BASE_CONFIG,
  domain: {
    enabled: true,
    apex: 'example.com',
    adminHost: 'admin.example.com',
    certificateArn: CERT_ARN,
    useRoute53: true,
    hostedZoneId: 'Z0123456789ABC',
  },
};

export function testConfig(overrides: Partial<InfraConfigInput> = {}): InfraConfig {
  return parseConfig({ ...BASE_CONFIG, ...overrides }, 'test config');
}

export function synth(config: InfraConfig, options: { certOnly?: boolean } = {}) {
  const app = new App();
  const stacks = addStacks(app, { config, certOnly: options.certOnly, account: TEST_ACCOUNT });
  return {
    app,
    stacks,
    // Template.fromStack also fails on circular dependencies between resources.
    main: stacks.main ? Template.fromStack(stacks.main) : undefined,
    cert: stacks.cert ? Template.fromStack(stacks.cert) : undefined,
  };
}

type Resource = { Type: string; Properties?: Record<string, unknown>; DependsOn?: string[] };

/** Every resource of a type, as [logicalId, resource]. */
export function resourcesOf(template: Template, type: string): [string, Resource][] {
  return Object.entries(template.toJSON().Resources as Record<string, Resource>).filter(
    ([, r]) => r.Type === type,
  );
}

export function onlyResource(
  template: Template,
  type: string,
  predicate: (r: Resource) => boolean = () => true,
) {
  const matches = resourcesOf(template, type).filter(([, r]) => predicate(r));
  if (matches.length !== 1)
    throw new Error(`Expected exactly one ${type}, found ${matches.length}`);
  return matches[0] as [string, Resource];
}

/** Flattened Fn::Join / Ref / GetAtt for readable assertions on string-ish values. */
export function render(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('Fn::Join' in v) {
      const [sep, parts] = v['Fn::Join'] as [string, unknown[]];
      return parts.map(render).join(sep);
    }
    if ('Ref' in v) return `\${${String(v.Ref)}}`;
    if ('Fn::GetAtt' in v) return `\${${(v['Fn::GetAtt'] as string[]).join('.')}}`;
  }
  return JSON.stringify(value);
}

/** Logical ids referenced anywhere inside a value (Ref / Fn::GetAtt). */
export function referencedIds(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => referencedIds(v, out));
  else if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.Ref === 'string' && !v.Ref.startsWith('AWS::')) out.add(v.Ref);
    if (Array.isArray(v['Fn::GetAtt'])) out.add(String((v['Fn::GetAtt'] as unknown[])[0]));
    Object.values(v).forEach((x) => referencedIds(x, out));
  }
  return out;
}
