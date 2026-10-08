import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  CACHE_CONTROL,
  ContentStoreError,
  serializeJson,
  type ContentStore,
  type PutFileOptions,
  type PutJsonOptions,
  type StoredJson,
} from '@vichitra/shared';
import type { AwsCredentials } from '../auth/types';

/**
 * Production ContentStore: signed S3 calls from the browser with the Identity Pool's
 * temporary credentials. JSON writes are conditional (If-Match / If-None-Match) — the
 * bucket policy refuses unconditional writes, so two devices can never overwrite each other.
 */
export class S3ContentStore implements ContentStore {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly siteUrl: string,
  ) {}

  static create(options: {
    region: string;
    bucket: string;
    siteUrl: string;
    credentials: () => Promise<AwsCredentials>;
  }): S3ContentStore {
    const client = new S3Client({
      region: options.region,
      credentials: options.credentials,
      // Default CRC32 checksums add headers the bucket CORS/policy don't need; keep requests minimal.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    return new S3ContentStore(client, options.bucket, options.siteUrl);
  }

  async getJson(key: string): Promise<StoredJson | null> {
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key, ResponseCacheControl: 'no-store' }),
      );
      const text = (await res.Body?.transformToString('utf-8')) ?? '';
      return { data: JSON.parse(text) as unknown, etag: res.ETag ?? '' };
    } catch (e) {
      const { status, name } = describe(e);
      // Without s3:ListBucket, S3 answers 403 AccessDenied (not 404) for a missing key.
      if (name === 'NoSuchKey' || status === 404 || (status === 403 && name === 'AccessDenied'))
        return null;
      throw mapS3Error(e, key, {});
    }
  }

  async putJson(key: string, data: unknown, options: PutJsonOptions): Promise<{ etag: string }> {
    if (!options.ifMatch && options.ifNoneMatch !== '*')
      throw new ContentStoreError('unknown', 'putJson requires ifMatch or ifNoneMatch');
    try {
      const res = await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: serializeJson(data),
          ContentType: 'application/json; charset=utf-8',
          CacheControl: options.cacheControl ?? CACHE_CONTROL.contentJson,
          IfMatch: options.ifMatch,
          IfNoneMatch: options.ifMatch ? undefined : options.ifNoneMatch,
        }),
      );
      return { etag: res.ETag ?? '' };
    } catch (e) {
      throw mapS3Error(e, key, {
        ifMatch: Boolean(options.ifMatch),
        ifNoneMatch: !options.ifMatch,
      });
    }
  }

  async putFile(key: string, body: Blob | Uint8Array, options: PutFileOptions): Promise<void> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: options.contentType,
          CacheControl: options.cacheControl || CACHE_CONTROL.immutable,
          IfNoneMatch: '*',
        }),
      );
    } catch (e) {
      throw mapS3Error(e, key, { ifNoneMatch: true });
    }
  }

  async deleteFile(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (e) {
      throw mapS3Error(e, key, {});
    }
  }

  publicUrl(key: string): string {
    return `${this.siteUrl.replace(/\/+$/, '')}/${key}`;
  }
}

function describe(e: unknown): { status?: number; name: string; message: string } {
  const err = e as {
    $metadata?: { httpStatusCode?: number };
    name?: string;
    Code?: string;
    message?: string;
  };
  return {
    status: err?.$metadata?.httpStatusCode,
    name: err?.name ?? err?.Code ?? '',
    message: err?.message ?? String(e),
  };
}

/** S3 error → ContentStoreError code the data layer understands. */
export function mapS3Error(
  e: unknown,
  key: string,
  ctx: { ifMatch?: boolean; ifNoneMatch?: boolean },
): ContentStoreError {
  if (e instanceof ContentStoreError) return e;
  const { status, name, message } = describe(e);
  if (status === 412 || name === 'PreconditionFailed')
    return ctx.ifNoneMatch
      ? new ContentStoreError('already-exists', `${key} already exists`, 412)
      : new ContentStoreError('precondition-failed', `${key} changed on another device`, 412);
  if (status === 409 || name === 'ConditionalRequestConflict')
    return new ContentStoreError(
      'precondition-failed',
      `${key} is being changed on another device`,
      409,
    );
  if (ctx.ifMatch && (status === 404 || name === 'NoSuchKey'))
    return new ContentStoreError('deleted-elsewhere', `${key} no longer exists`, 404);
  if (status === 403 || name === 'AccessDenied' || name === 'ExpiredToken')
    return new ContentStoreError(
      'access-denied',
      'Permission denied. Please sign in again.',
      status ?? 403,
    );
  if (
    status === undefined ||
    name === 'TypeError' ||
    name === 'NetworkError' ||
    /network|failed to fetch/i.test(message)
  )
    return new ContentStoreError(
      'network',
      'Could not reach the server. Check your internet connection.',
    );
  return new ContentStoreError('unknown', message || `S3 error (${name || status})`, status);
}
