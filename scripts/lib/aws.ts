import { ACMClient } from '@aws-sdk/client-acm';
import { CloudFormationClient } from '@aws-sdk/client-cloudformation';
import {
  CloudFrontClient,
  CreateInvalidationCommand,
  waitUntilInvalidationCompleted,
} from '@aws-sdk/client-cloudfront';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { S3Client } from '@aws-sdk/client-s3';
import { CERT_REGION, type InfraConfig } from './config.ts';
import { log } from './log.ts';

/**
 * AWS SDK v3 clients. Credentials come from the default provider chain, so AWS_PROFILE,
 * `aws sso login`, environment variables and instance roles all work unchanged.
 * Regions come from infra config — never from the machine's default region.
 */
export function awsClients(config: Pick<InfraConfig, 'region'>) {
  return {
    s3: new S3Client({ region: config.region }),
    cloudFormation: new CloudFormationClient({ region: config.region }),
    cognito: new CognitoIdentityProviderClient({ region: config.region }),
    /** CloudFront is global; its API lives in us-east-1. */
    cloudFront: new CloudFrontClient({ region: 'us-east-1' }),
    /** CloudFront certificates live in us-east-1. */
    acm: new ACMClient({ region: CERT_REGION }),
    certCloudFormation: new CloudFormationClient({ region: CERT_REGION }),
  };
}
export type AwsClients = ReturnType<typeof awsClients>;

interface AwsErrorShape {
  name?: string;
  Code?: string;
  $metadata?: { httpStatusCode?: number };
}

export const httpStatus = (e: unknown) => (e as AwsErrorShape)?.$metadata?.httpStatusCode;
export const errorName = (e: unknown) => (e as AwsErrorShape)?.name ?? (e as AwsErrorShape)?.Code;

/** 404 / NoSuchKey / NotFound (HeadObject has no body, so only the status is reliable). */
export const isNotFound = (e: unknown) =>
  httpStatus(e) === 404 || ['NoSuchKey', 'NotFound', 'NoSuchVersion'].includes(errorName(e) ?? '');

/** Conditional write lost (If-Match / If-None-Match): 412, or 409 when two writes raced. */
export const isPreconditionFailed = (e: unknown) =>
  httpStatus(e) === 412 || httpStatus(e) === 409 || errorName(e) === 'PreconditionFailed';

/** Invalidate paths on a distribution; optionally wait until the edge has dropped them. */
export async function invalidate(
  cloudFront: CloudFrontClient,
  distributionId: string,
  paths: string[],
  options: { wait?: boolean } = {},
): Promise<string> {
  const result = await cloudFront.send(
    new CreateInvalidationCommand({
      DistributionId: distributionId,
      InvalidationBatch: {
        CallerReference: `vichitra-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        Paths: { Quantity: paths.length, Items: paths },
      },
    }),
  );
  const id = result.Invalidation?.Id ?? '?';
  log.ok(`Invalidation ${id} created for ${paths.join(' ')} on ${distributionId}`);
  if (options.wait) {
    log.info('Waiting for the invalidation to finish (usually under a minute)…');
    await waitUntilInvalidationCompleted(
      { client: cloudFront, maxWaitTime: 900 },
      { DistributionId: distributionId, Id: id },
    );
    log.ok('Invalidation complete');
  }
  return id;
}
