/**
 * npm run cert:status [-- --stage prod]
 *
 * Shows the us-east-1 ACM certificate for the configured domain: its status and the
 * DNS validation CNAMEs to add at the domain's DNS provider (when not using Route 53).
 */
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { awsClients } from './lib/aws.ts';
import { describeCertificate, findCertificateArn, printValidationRecords } from './lib/cert.ts';
import { infraConfig } from './lib/config.ts';
import { fail, log, run } from './lib/log.ts';

const USAGE = `
Usage: npm run cert:status [-- --stage prod]
`;

run(async () => {
  const args = parseCli(USAGE, STAGE_OPTION);
  const config = infraConfig(args.stage);
  if (!config.domain.enabled)
    fail(
      `No domain is enabled in infra/config/${config.stage}.json; the site runs on its CloudFront URL.`,
    );

  const { acm, certCloudFormation } = awsClients(config);
  const arn = await findCertificateArn(acm, certCloudFormation, config);
  if (!arn)
    fail(
      `No certificate found for ${config.domain.apex} in us-east-1. Run \`npm run deploy:infra -- --cert\`.`,
    );

  log.step(`Certificate for ${config.domain.apex}`);
  const cert = await describeCertificate(acm, arn);
  printValidationRecords(cert);
  if (cert.NotAfter)
    log.info(
      `Valid until ${cert.NotAfter.toISOString().slice(0, 10)} (renews automatically while DNS stays in place)`,
    );

  if (cert.Status === 'ISSUED' && config.domain.certificateArn !== arn)
    log.warn(
      `Issued, but infra/config/${config.stage}.json has no/another certificateArn. Set "certificateArn": "${arn}" ` +
        'then run `npm run deploy:infra`.',
    );
  else if (cert.Status === 'ISSUED') log.ok('Issued and configured.');
  if (cert.InUseBy?.length) log.dim(`In use by: ${cert.InUseBy.join(', ')}`);
});
