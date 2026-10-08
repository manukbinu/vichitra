import { Duration } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';
import { CONTENT_PREFIX, MEDIA_PREFIX } from '@vichitra/shared';
import { createPrivateBucket } from './private-bucket.ts';

export interface ContentBucketProps {
  bucketName: string;
  contentNoncurrentDays: number;
  contentNoncurrentKeep: number;
  mediaNoncurrentDays: number;
}

/**
 * The content bucket: the three JSON docs + media. There is no database — this
 * bucket IS the content store. Versioned so every save can be restored
 * (`npm run content:restore`); old versions age out via lifecycle rules.
 */
export class ContentBucket extends Construct {
  readonly bucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: ContentBucketProps) {
    super(scope, id);
    this.bucket = createPrivateBucket(this, 'Bucket', {
      bucketName: props.bucketName,
      versioned: true,
      lifecycleRules: [
        {
          id: 'content-noncurrent',
          prefix: CONTENT_PREFIX,
          noncurrentVersionExpiration: Duration.days(props.contentNoncurrentDays),
          noncurrentVersionsToRetain: props.contentNoncurrentKeep,
        },
        {
          id: 'media-noncurrent',
          prefix: MEDIA_PREFIX,
          noncurrentVersionExpiration: Duration.days(props.mediaNoncurrentDays),
        },
        { id: 'expired-delete-markers', expiredObjectDeleteMarker: true },
        { id: 'abort-incomplete-uploads', abortIncompleteMultipartUploadAfter: Duration.days(1) },
      ],
    });
  }

  /** Browser access from the admin portal origin(s) only. No localhost on prod. */
  allowAdminOrigins(origins: string[]): void {
    this.bucket.addCorsRule({
      allowedOrigins: origins,
      allowedMethods: [
        s3.HttpMethods.GET,
        s3.HttpMethods.HEAD,
        s3.HttpMethods.PUT,
        s3.HttpMethods.DELETE,
      ],
      allowedHeaders: ['*'],
      exposedHeaders: ['ETag', 'x-amz-version-id'],
      maxAge: 3600,
    });
  }
}
