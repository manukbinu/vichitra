import { Duration } from 'aws-cdk-lib';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { functionCode } from '../functions.ts';
import type { CachePolicies } from './cache-policies.ts';
import type { SecurityHeaders } from './security-headers.ts';

/** Custom domain attachment (only once a domain is bought and its us-east-1 cert issued). */
export interface DomainAttachment {
  domainNames: string[];
  certificate: acm.ICertificate;
}

interface DistributionBase {
  stage: string;
  cache: CachePolicies;
  headers: SecurityHeaders;
  domain?: DomainAttachment;
}

const COMMON: Pick<
  cloudfront.DistributionProps,
  'priceClass' | 'httpVersion' | 'enableIpv6' | 'defaultRootObject'
> = {
  // PriceClass_100 excludes India; 200 includes the Mumbai/Chennai/… edges.
  priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
  httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
  enableIpv6: true,
  defaultRootObject: 'index.html',
};

function domainProps(domain?: DomainAttachment): Partial<cloudfront.DistributionProps> {
  return domain
    ? {
        domainNames: domain.domainNames,
        certificate: domain.certificate,
        minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      }
    : {};
}

/** S3 origin reached through Origin Access Control with read-only (GetObject) access. */
const readOnlyOrigin = (bucket: s3.IBucket) =>
  origins.S3BucketOrigin.withOriginAccessControl(bucket, {
    originAccessLevels: [cloudfront.AccessLevel.READ],
  });

export interface SiteDistributionProps extends DistributionBase {
  siteBucket: s3.IBucket;
  contentBucket: s3.IBucket;
  /** Apex host for www/cloudfront.net → apex redirects; '' while no domain is enabled. */
  canonicalHost: string;
}

/**
 * Public site: default + /assets/* from the site bucket, /content/* and /media/*
 * from the content bucket (same origin, no CORS for visitors).
 */
export class SiteDistribution extends Construct {
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: SiteDistributionProps) {
    super(scope, id);
    const { cache, headers } = props;

    const viewerRequest = new cloudfront.Function(this, 'ViewerRequest', {
      comment: 'www/cloudfront.net redirects + per-route HTML shells',
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        functionCode('site-viewer-request', { __CANONICAL_HOST__: props.canonicalHost }),
      ),
    });

    const siteOrigin = readOnlyOrigin(props.siteBucket);
    // One origin object for both content paths → one origin + one OAC grant.
    const contentOrigin = readOnlyOrigin(props.contentBucket);
    const https = cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS;

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      ...COMMON,
      ...domainProps(props.domain),
      comment: `vichitra-${props.stage} public site`,
      defaultBehavior: {
        origin: siteOrigin,
        viewerProtocolPolicy: https,
        cachePolicy: cache.html,
        responseHeadersPolicy: headers.site,
        functionAssociations: [
          { function: viewerRequest, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: {
        '/assets/*': {
          origin: siteOrigin,
          viewerProtocolPolicy: https,
          cachePolicy: cache.optimized,
          responseHeadersPolicy: headers.site,
        },
        '/content/*': {
          origin: contentOrigin,
          viewerProtocolPolicy: https,
          cachePolicy: cache.contentJson,
          responseHeadersPolicy: headers.content,
        },
        '/media/*': {
          origin: contentOrigin,
          viewerProtocolPolicy: https,
          cachePolicy: cache.optimized,
          responseHeadersPolicy: headers.media,
        },
      },
      // Missing objects come back from S3 as 403 (no ListBucket). Serve the 404 shell
      // with a real 404 status so search engines never see soft-404s.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: '/404.html',
        ttl: Duration.seconds(10),
      })),
    });
  }
}

export interface AdminDistributionProps extends DistributionBase {
  adminBucket: s3.IBucket;
}

/** Admin portal SPA. No error responses: unknown files are real 403/404s. */
export class AdminDistribution extends Construct {
  readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: AdminDistributionProps) {
    super(scope, id);
    const { cache, headers } = props;

    const viewerRequest = new cloudfront.Function(this, 'ViewerRequest', {
      comment: 'SPA fallback: extensionless paths to /index.html',
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(functionCode('admin-viewer-request')),
    });

    const adminOrigin = readOnlyOrigin(props.adminBucket);
    const https = cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS;

    this.distribution = new cloudfront.Distribution(this, 'Distribution', {
      ...COMMON,
      ...domainProps(props.domain),
      comment: `vichitra-${props.stage} admin portal`,
      defaultBehavior: {
        origin: adminOrigin,
        viewerProtocolPolicy: https,
        cachePolicy: cache.html,
        responseHeadersPolicy: headers.admin,
        functionAssociations: [
          { function: viewerRequest, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: {
        '/assets/*': {
          origin: adminOrigin,
          viewerProtocolPolicy: https,
          cachePolicy: cache.optimized,
          responseHeadersPolicy: headers.admin,
        },
      },
    });
  }
}
