import { createHash } from 'node:crypto';
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { log } from './log.ts';
import { pruneCandidates, type UploadFile } from './upload-plan.ts';
import { formatBytes, mapLimit } from './util.ts';

export { planUpload, readDirFiles, type UploadFile } from './upload-plan.ts';

export interface ExistingObject {
  key: string;
  etag?: string;
  lastModified?: Date;
}

export async function listObjects(
  s3: S3Client,
  bucket: string,
  prefix?: string,
): Promise<ExistingObject[]> {
  const out: ExistingObject[] = [];
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
    );
    for (const o of page.Contents ?? [])
      if (o.Key) out.push({ key: o.Key, etag: o.ETag, lastModified: o.LastModified });
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return out;
}

export interface SyncOptions {
  dryRun?: boolean;
  /** Re-upload even when the ETag matches (e.g. after changing Cache-Control rules). */
  force?: boolean;
  /** Delete assets/** no longer in the build and older than 30 days. */
  prune?: boolean;
  concurrency?: number;
}

/**
 * Upload a planned file set to a bucket in tier order, skipping unchanged files
 * (ETag == MD5). Keys are already POSIX. Returns counts for the summary line.
 */
export async function syncToBucket(
  s3: S3Client,
  bucket: string,
  plan: UploadFile[],
  options: SyncOptions = {},
) {
  const existing = await listObjects(s3, bucket);
  const remoteEtags = new Map(existing.map((o) => [o.key, o.etag]));
  const changed = plan.filter((f) => options.force || remoteEtags.get(f.key) !== f.etag);
  const skipped = plan.length - changed.length;
  const bytes = changed.reduce((n, f) => n + f.body.byteLength, 0);
  log.info(
    `${changed.length} to upload (${formatBytes(bytes)}), ${skipped} unchanged → s3://${bucket}`,
  );

  const tiers = [...new Set(changed.map((f) => f.tier))].sort((a, b) => a - b);
  for (const tier of tiers) {
    const wave = changed.filter((f) => f.tier === tier);
    await mapLimit(wave, options.concurrency ?? 8, async (f) => {
      if (options.dryRun)
        return log.dim(`[dry-run] ${f.key}  (${f.contentType}; ${f.cacheControl})`);
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: f.key,
          Body: f.body,
          ContentType: f.contentType,
          CacheControl: f.cacheControl,
          ContentMD5: createHash('md5').update(f.body).digest('base64'),
        }),
      );
      log.dim(`↑ ${f.key}`);
    });
  }

  let pruned: string[] = [];
  if (options.prune) {
    pruned = pruneCandidates(existing, new Set(plan.map((f) => f.key)));
    for (let i = 0; i < pruned.length; i += 1000) {
      const batch = pruned.slice(i, i + 1000);
      if (options.dryRun) batch.forEach((key) => log.dim(`[dry-run] delete ${key}`));
      else
        await s3.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
          }),
        );
    }
    log.info(`Pruned ${pruned.length} old asset file(s).`);
  }
  return { uploaded: changed.length, skipped, pruned: pruned.length };
}
