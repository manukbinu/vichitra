import type { AdminRuntimeConfig } from '@vichitra/shared';
import type { Adapters } from './types';

export type { Adapters } from './types';

export class AdminConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AdminConfigError';
  }
}

/**
 * Build the adapter set for this runtime config.
 *  - mode 'aws'   → Cognito auth, S3 store, CloudFront invalidation (lazy-loaded chunks).
 *  - mode 'local' → devkit stand-ins, ONLY in a Vite dev build. `import.meta.env.DEV` is a
 *    compile-time constant, so production builds drop the local branch and its module
 *    entirely (test/dist.test.ts greps dist/ to prove it).
 *  - mode 'demo'  → browser-only client preview, ONLY in a build made with
 *    VITE_ADMIN_DEMO=true (also a compile-time constant).
 */
export async function createAdapters(config: AdminRuntimeConfig): Promise<Adapters> {
  if (config.mode === 'local') {
    if (import.meta.env.DEV) {
      const { createLocalAdapters } = await import('./local');
      return createLocalAdapters(config);
    }
    throw new AdminConfigError(
      'This admin build cannot run in local mode. Deploy it with `npm run deploy:admin`.',
    );
  }

  if (config.mode === 'demo') {
    if (import.meta.env.VITE_ADMIN_DEMO === 'true') {
      const { createDemoAdapters } = await import('./demo');
      return createDemoAdapters(config);
    }
    throw new AdminConfigError('This admin build cannot run in demo mode.');
  }

  const [{ CognitoAuth }, { S3ContentStore }, { createCloudFrontInvalidator }] = await Promise.all([
    import('./auth/cognito'),
    import('./store/s3'),
    import('./invalidate/cloudfront'),
  ]);
  const auth = new CognitoAuth(config);
  const credentials = () => auth.getAwsCredentials();
  return {
    config,
    auth,
    store: S3ContentStore.create({
      region: config.region,
      bucket: config.contentBucket,
      siteUrl: config.siteUrl,
      credentials,
    }),
    invalidate: createCloudFrontInvalidator({
      distributionId: config.siteDistributionId,
      credentials,
    }),
  };
}
