import { CfnOutput, Stack, Tags, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import type * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import type { Construct } from 'constructs';
import {
  bucketName,
  contentBucketHost,
  siteHosts,
  type InfraConfig,
} from '../config/load-config.ts';
import { AdminAuth } from './constructs/admin-auth.ts';
import { CostBudget, requireBudgetEmail } from './constructs/budget.ts';
import { CachePolicies } from './constructs/cache-policies.ts';
import { ContentBucket } from './constructs/content-store.ts';
import { createPrivateBucket } from './constructs/private-bucket.ts';
import { SecurityHeaders } from './constructs/security-headers.ts';
import {
  AdminDistribution,
  SiteDistribution,
  type DomainAttachment,
} from './constructs/static-site.ts';
import type { StackOutputs } from './outputs.ts';

export interface VichitraStackProps extends StackProps {
  config: InfraConfig;
}

export { OUTPUT_KEYS, type OutputKey } from './outputs.ts';

/**
 * Everything in ap-south-1: three private buckets, two CloudFront distributions,
 * Cognito (admin sign-in only) and a cost budget. Zero Lambda functions, zero
 * custom resources, no database. Dependency edges are kept one-way:
 * content bucket CORS → admin distribution; site distribution → content bucket.
 */
export class VichitraStack extends Stack {
  constructor(scope: Construct, id: string, props: VichitraStackProps) {
    super(scope, id, props);
    const config = props.config;
    const { domain, stage } = config;
    Tags.of(this).add('project', 'vichitra');
    Tags.of(this).add('stage', stage);

    if (domain.enabled && !domain.certificateArn)
      throw new Error(
        'domain.enabled is true but domain.certificateArn is empty. Run `npm run deploy:infra -- --cert`, ' +
          'add the DNS validation records, then put the issued certificate ARN in infra/config/' +
          `${stage}.json.`,
      );

    // Fail before creating anything when nobody would receive cost alerts.
    requireBudgetEmail(stage, config.budgetEmail);

    const siteBucket = createPrivateBucket(this, 'SiteBucket', {
      bucketName: bucketName(config, 'site'),
    });
    const adminBucket = createPrivateBucket(this, 'AdminBucket', {
      bucketName: bucketName(config, 'admin'),
    });
    const content = new ContentBucket(this, 'Content', {
      bucketName: bucketName(config, 'content'),
      contentNoncurrentDays: config.contentNoncurrentDays,
      contentNoncurrentKeep: config.contentNoncurrentKeep,
      mediaNoncurrentDays: config.mediaNoncurrentDays,
    });

    const cache = new CachePolicies(this, 'CachePolicies', { stage });
    const headers = new SecurityHeaders(this, 'SecurityHeaders', {
      stage,
      region: config.region,
      contentBucketHost: contentBucketHost(config),
      apex: domain.enabled ? domain.apex : undefined,
    });

    const certificate = domain.enabled
      ? acm.Certificate.fromCertificateArn(this, 'Certificate', domain.certificateArn)
      : undefined;
    const attach = (domainNames: string[]): DomainAttachment | undefined =>
      certificate ? { domainNames, certificate } : undefined;

    const admin = new AdminDistribution(this, 'Admin', {
      stage,
      cache,
      headers,
      adminBucket,
      domain: attach([domain.adminHost]),
    });

    const adminUrl = domain.enabled
      ? `https://${domain.adminHost}`
      : `https://${admin.distribution.distributionDomainName}`;
    content.allowAdminOrigins(
      unique([
        `https://${admin.distribution.distributionDomainName}`,
        ...(domain.enabled ? [`https://${domain.adminHost}`] : []),
        ...config.extraAdminOrigins,
      ]),
    );

    const site = new SiteDistribution(this, 'Site', {
      stage,
      cache,
      headers,
      siteBucket,
      contentBucket: content.bucket,
      canonicalHost: domain.enabled ? domain.apex : '',
      domain: attach(siteHosts(config)),
    });
    const siteUrl = domain.enabled
      ? `https://${domain.apex}`
      : `https://${site.distribution.distributionDomainName}`;

    const auth = new AdminAuth(this, 'Auth', {
      stage,
      contentBucket: content.bucket,
      siteDistribution: site.distribution,
      adminUrl,
      refreshTokenDays: config.refreshTokenDays,
    });

    new CostBudget(this, 'CostBudget', {
      stage,
      nameSuffix: config.nameSuffix,
      email: config.budgetEmail,
      monthlyUsd: config.budgetUsd,
    });

    if (domain.enabled && domain.useRoute53) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
        hostedZoneId: domain.hostedZoneId,
        zoneName: domain.apex,
      });
      aliasRecords(this, zone, 'Apex', domain.apex, site.distribution);
      aliasRecords(this, zone, 'Www', `www.${domain.apex}`, site.distribution);
      aliasRecords(this, zone, 'AdminHost', domain.adminHost, admin.distribution);
    }

    const outputs: StackOutputs = {
      Region: this.region,
      SiteUrl: siteUrl,
      AdminUrl: adminUrl,
      SiteBucketName: siteBucket.bucketName,
      AdminBucketName: adminBucket.bucketName,
      ContentBucketName: content.bucket.bucketName,
      SiteDistributionId: site.distribution.distributionId,
      AdminDistributionId: admin.distribution.distributionId,
      SiteDistributionDomainName: site.distribution.distributionDomainName,
      AdminDistributionDomainName: admin.distribution.distributionDomainName,
      UserPoolId: auth.userPool.userPoolId,
      UserPoolClientId: auth.client.userPoolClientId,
      IdentityPoolId: auth.identityPool.identityPoolId,
    };
    for (const [key, value] of Object.entries(outputs)) new CfnOutput(this, key, { value });
  }
}

function aliasRecords(
  scope: Construct,
  zone: route53.IHostedZone,
  id: string,
  recordName: string,
  distribution: cloudfront.IDistribution,
): void {
  const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution));
  new route53.ARecord(scope, `${id}A`, { zone, recordName, target });
  new route53.AaaaRecord(scope, `${id}Aaaa`, { zone, recordName, target });
}

const unique = (values: string[]) => [...new Set(values)];
