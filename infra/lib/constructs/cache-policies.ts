import { Duration } from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { Construct } from 'constructs';

/**
 * Edge caching (see "Caching" in docs/IMPLEMENTATION-PLAN.md):
 *  - html:        HTML shells + admin config.json (uploaded no-cache; deploys invalidate /*)
 *  - contentJson: /content/*.json, ≤60s at the edge; the admin invalidates /content/* after saves
 *  - optimized:   hashed /assets/* and immutable /media/* (AWS managed CachingOptimized)
 */
export class CachePolicies extends Construct {
  readonly html: cloudfront.ICachePolicy;
  readonly contentJson: cloudfront.ICachePolicy;
  readonly optimized: cloudfront.ICachePolicy = cloudfront.CachePolicy.CACHING_OPTIMIZED;

  constructor(scope: Construct, id: string, props: { stage: string }) {
    super(scope, id);
    this.html = new cloudfront.CachePolicy(this, 'Html', {
      comment: `vichitra-${props.stage} HTML shells`,
      minTtl: Duration.seconds(0),
      defaultTtl: Duration.seconds(300),
      maxTtl: Duration.days(365),
      enableAcceptEncodingGzip: true,
      enableAcceptEncodingBrotli: true,
      queryStringBehavior: cloudfront.CacheQueryStringBehavior.none(),
      cookieBehavior: cloudfront.CacheCookieBehavior.none(),
      headerBehavior: cloudfront.CacheHeaderBehavior.none(),
    });
    this.contentJson = new cloudfront.CachePolicy(this, 'ContentJson', {
      comment: `vichitra-${props.stage} content JSON`,
      minTtl: Duration.seconds(0),
      defaultTtl: Duration.seconds(60),
      maxTtl: Duration.seconds(300),
      enableAcceptEncodingGzip: true,
      enableAcceptEncodingBrotli: true,
      queryStringBehavior: cloudfront.CacheQueryStringBehavior.none(),
      cookieBehavior: cloudfront.CacheCookieBehavior.none(),
      headerBehavior: cloudfront.CacheHeaderBehavior.none(),
    });
  }
}
