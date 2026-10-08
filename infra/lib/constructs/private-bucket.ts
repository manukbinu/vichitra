import { RemovalPolicy } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';

export interface PrivateBucketProps {
  bucketName: string;
  versioned?: boolean;
  lifecycleRules?: s3.LifecycleRule[];
}

/**
 * Locked-down S3 bucket: no public access, no ACLs, TLS only, SSE-S3, kept on stack
 * deletion. Never uses autoDeleteObjects (that would add a Lambda custom resource).
 */
export function createPrivateBucket(
  scope: Construct,
  id: string,
  props: PrivateBucketProps,
): s3.Bucket {
  return new s3.Bucket(scope, id, {
    bucketName: props.bucketName,
    blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
    objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
    encryption: s3.BucketEncryption.S3_MANAGED,
    enforceSSL: true,
    minimumTLSVersion: 1.2,
    versioned: props.versioned ?? false,
    lifecycleRules: props.lifecycleRules,
    removalPolicy: RemovalPolicy.RETAIN,
  });
}
