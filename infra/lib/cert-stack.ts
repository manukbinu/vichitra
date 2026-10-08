import { CfnOutput, Stack, Tags, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import type { Construct } from 'constructs';
import type { InfraConfig } from '../config/load-config.ts';
import { CERT_OUTPUT_KEY } from './outputs.ts';

export interface CertStackProps extends StackProps {
  config: InfraConfig;
}

/**
 * us-east-1 ACM certificate for the apex, www and admin hosts (CloudFront only reads
 * certificates from us-east-1). Deployed on its own by `npm run deploy:infra -- --cert`;
 * the main stack receives the ARN through config, never through a cross-region reference.
 * Without Route 53 the deploy waits until the owner adds the validation CNAMEs at their
 * DNS provider (`npm run cert:status` prints them).
 */
export class CertStack extends Stack {
  readonly certificate: acm.Certificate;

  constructor(scope: Construct, id: string, props: CertStackProps) {
    super(scope, id, props);
    const { domain, stage } = props.config;
    if (!domain.enabled) throw new Error('CertStack requires domain.enabled = true');
    Tags.of(this).add('project', 'vichitra');
    Tags.of(this).add('stage', stage);

    const validation = domain.useRoute53
      ? acm.CertificateValidation.fromDns(
          route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
            hostedZoneId: domain.hostedZoneId,
            zoneName: domain.apex,
          }),
        )
      : acm.CertificateValidation.fromDns();

    this.certificate = new acm.Certificate(this, 'Certificate', {
      certificateName: `vichitra-${stage}`,
      domainName: domain.apex,
      subjectAlternativeNames: [`www.${domain.apex}`, domain.adminHost],
      validation,
    });

    new CfnOutput(this, CERT_OUTPUT_KEY, { value: this.certificate.certificateArn });
  }
}
