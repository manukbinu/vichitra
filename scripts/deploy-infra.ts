/**
 * npm run deploy:infra [-- --cert] [--stage prod]
 *
 * Deploys the CDK app in infra/ with the pinned CDK CLI (no global install, no shell).
 *   (default)  Vichitra-<stage> in ap-south-1: buckets, CloudFront, Cognito, budget.
 *   --cert     Vichitra-<stage>-cert in us-east-1 only (needs domain.enabled). Prints the
 *              DNS validation records while CloudFormation waits, then the certificate ARN
 *              to paste into infra/config/<stage>.json → domain.certificateArn.
 * IAM/security-group widening always asks for approval (--require-approval broadening).
 */
import { setTimeout as delay } from 'node:timers/promises';
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { awsClients } from './lib/aws.ts';
import { describeCertificate, findCertificateArn, printValidationRecords } from './lib/cert.ts';
import { certStackName, infraConfig, mainStackName, type InfraConfig } from './lib/config.ts';
import { fail, log, run } from './lib/log.ts';
import { runCdk } from './lib/proc.ts';
import { getCertificateArnOutput, getStackOutputs } from './lib/stack-outputs.ts';

const USAGE = `
Usage: npm run deploy:infra [-- --cert] [--stage prod]

  --cert     deploy only the us-east-1 ACM certificate stack (domain must be enabled)
  --stage    infra/config/<stage>.json to use (default prod)
`;

/** While the cert stack waits on DNS validation, show the records the owner must add. */
async function watchValidation(config: InfraConfig, signal: AbortSignal): Promise<void> {
  const { acm, certCloudFormation } = awsClients(config);
  // Ignore any ARN already in config: we want the certificate this deploy is creating.
  const lookup = { ...config, domain: { ...config.domain, certificateArn: '' } };
  while (!signal.aborted) {
    try {
      await delay(15_000, undefined, { signal });
      const arn = await findCertificateArn(acm, certCloudFormation, lookup);
      if (!arn) continue;
      const cert = await describeCertificate(acm, arn);
      if (
        cert.Status !== 'PENDING_VALIDATION' ||
        !cert.DomainValidationOptions?.every((o) => o.ResourceRecord)
      )
        continue;
      log.step('Waiting for DNS validation');
      if (config.domain.useRoute53)
        log.info(
          'Route 53 validation records are created automatically; this usually takes a few minutes.',
        );
      printValidationRecords(cert);
      return;
    } catch {
      // Aborted, or a transient lookup error: the deploy itself reports real failures.
    }
  }
}

async function deployCert(config: InfraConfig, stage: string): Promise<void> {
  if (!config.domain.enabled)
    fail(
      `domain.enabled is false in infra/config/${stage}.json. Set domain.enabled, apex and adminHost first.`,
    );
  log.step(
    `Deploying ${certStackName(config)} (us-east-1 ACM certificate for ${config.domain.apex})`,
  );
  if (!config.domain.useRoute53)
    log.warn(
      'DNS validation without Route 53: this waits until you add the CNAME records it prints. ' +
        'Ctrl+C is safe (CloudFormation keeps waiting); check with `npm run cert:status` and re-run this later.',
    );

  const stop = new AbortController();
  const watcher = watchValidation(config, stop.signal);
  try {
    await runCdk([
      'deploy',
      certStackName(config),
      '-c',
      `stage=${stage}`,
      '-c',
      'certOnly=true',
      '--require-approval',
      'broadening',
    ]);
  } finally {
    stop.abort();
  }
  await watcher;

  const { certCloudFormation } = awsClients(config);
  const arn = await getCertificateArnOutput(certCloudFormation, config);
  log.step('Certificate issued');
  if (!arn) return fail(`Could not read the CertificateArn output of ${certStackName(config)}.`);
  log.ok(arn);
  if (config.domain.certificateArn === arn)
    log.info('infra/config already has this ARN. Next: npm run deploy:infra');
  else
    log.info(
      `Next: put it in infra/config/${stage}.json → "domain": { "certificateArn": "${arn}" }, then run ` +
        '`npm run deploy:infra`, `npm run deploy:web` and `npm run deploy:admin`.',
    );
}

async function deployMain(config: InfraConfig, stage: string): Promise<void> {
  if (!config.budgetEmail)
    fail(
      `budgetEmail is empty in infra/config/${stage}.json. Set it (or VICHITRA_BUDGET_EMAIL) so cost alerts reach someone.`,
    );
  if (config.domain.enabled && !config.domain.certificateArn)
    fail(
      'domain.enabled is true but domain.certificateArn is empty. Run `npm run deploy:infra -- --cert` first.',
    );

  log.step(`Deploying ${mainStackName(config)} to ${config.region}`);
  await runCdk([
    'deploy',
    mainStackName(config),
    '-c',
    `stage=${stage}`,
    '--require-approval',
    'broadening',
  ]);

  const outputs = await getStackOutputs(awsClients(config).cloudFormation, config);
  log.step('Deployed');
  log.table([
    ['Output', 'Value'],
    ['Website', outputs.SiteUrl],
    ['Admin portal', outputs.AdminUrl],
    ['Content bucket', outputs.ContentBucketName],
    ['User pool', outputs.UserPoolId],
  ]);
  log.info(
    'Next (first time): npm run deploy:seed → npm run deploy:web → npm run deploy:admin → npm run admin:create-user -- --email you@example.com',
  );
}

run(async () => {
  const args = parseCli(USAGE, { ...STAGE_OPTION, cert: { type: 'boolean', default: false } });
  const config = infraConfig(args.stage);
  if (args.cert) await deployCert(config, config.stage);
  else await deployMain(config, config.stage);
});
