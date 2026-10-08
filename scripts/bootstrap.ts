/**
 * npm run bootstrap [-- --stage prod]
 *
 * One-time CDK bootstrap (the CDKToolkit stack CDK needs before any deploy) of
 * aws://<account>/ap-south-1, plus us-east-1 when a domain is enabled (the
 * certificate stack lives there). The account is infra config `account`, or the
 * account of the current credentials (AWS_PROFILE / SSO) when that is empty.
 */
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { CERT_REGION, infraConfig } from './lib/config.ts';
import { fail, log, run } from './lib/log.ts';
import { runCdk } from './lib/proc.ts';

const USAGE = `
Usage: npm run bootstrap [-- --stage prod]

Bootstraps CDK in the stage's region (and us-east-1 when a domain is enabled).
Run once per AWS account, after \`aws sso login\`.
`;

run(async () => {
  const args = parseCli(USAGE, STAGE_OPTION);
  const config = infraConfig(args.stage);
  const stage = config.stage;
  // CDK synthesizes the app even for explicit environments. While the certificate ARN is
  // still missing, synthesize only the certificate stack so bootstrapping cannot fail on it.
  const certOnly = config.domain.enabled && !config.domain.certificateArn;
  if (!certOnly && !config.budgetEmail)
    fail(
      `Set budgetEmail in infra/config/${stage}.json (or VICHITRA_BUDGET_EMAIL) before bootstrapping.`,
    );

  // 'unknown-account' tells the CDK CLI to use the account of the current credentials.
  const account = config.account || 'unknown-account';
  const regions = [...new Set([config.region, ...(config.domain.enabled ? [CERT_REGION] : [])])];
  const environments = regions.map((region) => `aws://${account}/${region}`);

  log.step(`Bootstrapping CDK in ${regions.join(' + ')}`);
  await runCdk([
    'bootstrap',
    ...environments,
    '-c',
    `stage=${stage}`,
    ...(certOnly ? ['-c', 'certOnly=true'] : []),
  ]);
  log.ok('Bootstrap complete. Next: npm run deploy:infra');
});
