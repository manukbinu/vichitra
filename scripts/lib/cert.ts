import {
  DescribeCertificateCommand,
  ListCertificatesCommand,
  type ACMClient,
  type CertificateDetail,
} from '@aws-sdk/client-acm';
import type { CloudFormationClient } from '@aws-sdk/client-cloudformation';
import type { InfraConfig } from './config.ts';
import { log } from './log.ts';
import { getCertificateArnOutput } from './stack-outputs.ts';

/**
 * The us-east-1 certificate for this stage: the ARN in config, else the cert stack's
 * output, else the newest ACM certificate whose primary name is the apex.
 */
export async function findCertificateArn(
  acm: ACMClient,
  certCloudFormation: CloudFormationClient,
  config: InfraConfig,
): Promise<string | null> {
  if (config.domain.certificateArn) return config.domain.certificateArn;
  const fromStack = await getCertificateArnOutput(certCloudFormation, config).catch(() => null);
  if (fromStack) return fromStack;
  let token: string | undefined;
  const matches: { arn: string; created: number }[] = [];
  do {
    const page = await acm.send(new ListCertificatesCommand({ NextToken: token, MaxItems: 100 }));
    for (const c of page.CertificateSummaryList ?? [])
      if (c.DomainName === config.domain.apex && c.CertificateArn)
        matches.push({ arn: c.CertificateArn, created: c.CreatedAt?.getTime() ?? 0 });
    token = page.NextToken;
  } while (token);
  return matches.sort((a, b) => b.created - a.created)[0]?.arn ?? null;
}

export async function describeCertificate(acm: ACMClient, arn: string): Promise<CertificateDetail> {
  const { Certificate } = await acm.send(new DescribeCertificateCommand({ CertificateArn: arn }));
  if (!Certificate) throw new Error(`Certificate ${arn} not found`);
  return Certificate;
}

export interface ValidationRecord {
  domain: string;
  status: string;
  name: string;
  type: string;
  value: string;
}

export function validationRecords(cert: CertificateDetail): ValidationRecord[] {
  return (cert.DomainValidationOptions ?? []).map((o) => ({
    domain: o.DomainName ?? '?',
    status: o.ValidationStatus ?? '?',
    name: o.ResourceRecord?.Name ?? '(not ready yet)',
    type: o.ResourceRecord?.Type ?? 'CNAME',
    value: o.ResourceRecord?.Value ?? '',
  }));
}

/** Print the CNAMEs to add at the DNS provider (same record may cover several names). */
export function printValidationRecords(cert: CertificateDetail): void {
  const records = validationRecords(cert);
  log.info(`Certificate: ${cert.CertificateArn}`);
  log.info(`Status:      ${cert.Status}${cert.FailureReason ? ` (${cert.FailureReason})` : ''}`);
  if (!records.length) return;
  log.table([
    ['Domain', 'Validation', 'Type', 'Record name', 'Record value'],
    ...records.map((r) => [r.domain, r.status, r.type, r.name, r.value]),
  ]);
  const distinct = new Map(records.filter((r) => r.value).map((r) => [r.name, r]));
  if (cert.Status === 'PENDING_VALIDATION' && distinct.size)
    log.warn(
      `Add ${distinct.size} CNAME record(s) above at your DNS provider (host = record name without the trailing ` +
        'domain if your provider appends it). Validation usually completes within 30 minutes of the records resolving.',
    );
}
