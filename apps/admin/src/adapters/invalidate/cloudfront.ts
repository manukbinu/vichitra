import { CloudFrontClient, CreateInvalidationCommand } from '@aws-sdk/client-cloudfront';
import { nanoid } from 'nanoid';
import type { AwsCredentials } from '../auth/types';
import type { Invalidator } from './types';

/** CloudFront is a global service: its API lives in us-east-1 whatever the bucket region. */
export function createCloudFrontInvalidator(options: {
  distributionId: string;
  credentials: () => Promise<AwsCredentials>;
}): Invalidator {
  const client = new CloudFrontClient({ region: 'us-east-1', credentials: options.credentials });
  return async (paths) => {
    const items = [...new Set(paths)];
    if (!items.length) return;
    await client.send(
      new CreateInvalidationCommand({
        DistributionId: options.distributionId,
        InvalidationBatch: {
          CallerReference: `admin-${Date.now()}-${nanoid(8)}`,
          Paths: { Quantity: items.length, Items: items },
        },
      }),
    );
  };
}
