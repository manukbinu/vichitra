/**
 * npm run backup:pull [-- --out <dir>] [--stage prod]
 *
 * Downloads the three content documents and every image variant they reference into
 * backups/<IST date>/ (same key layout as the bucket: content/*.json, media/**), plus
 * a manifest.json with the S3 version ids. Restore a document with content:restore.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { DOC_KEYS, DOC_KINDS, safeParseDoc, toIstIso, type DocKind } from '@vichitra/shared';
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { awsClients, isNotFound } from './lib/aws.ts';
import { infraConfig } from './lib/config.ts';
import { referencedMediaKeys } from './lib/content-check.ts';
import { log, run } from './lib/log.ts';
import { BACKUPS_DIR } from './lib/paths.ts';
import { getStackOutputs } from './lib/stack-outputs.ts';
import { formatBytes, mapLimit } from './lib/util.ts';

const USAGE = `
Usage: npm run backup:pull [-- --out <dir>] [--stage prod]

Saves content/*.json + all referenced media to backups/<date>/ (or --out).
`;

async function download(s3: S3Client, bucket: string, key: string) {
  const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const bytes = (await res.Body?.transformToByteArray()) ?? new Uint8Array();
  return {
    bytes,
    etag: res.ETag ?? '',
    versionId: res.VersionId ?? null,
    lastModified: res.LastModified ?? null,
  };
}

/** backups/2026-10-08, or backups/2026-10-08-1405 when today's folder already exists. */
function backupDir(out: string | undefined): string {
  if (out) return resolve(out);
  const iso = toIstIso(new Date());
  const day = join(BACKUPS_DIR, iso.slice(0, 10));
  return existsSync(day) ? `${day}-${iso.slice(11, 16).replace(':', '')}${iso.slice(17, 19)}` : day;
}

function save(root: string, key: string, bytes: Uint8Array) {
  const file = join(root, ...key.split('/'));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

run(async () => {
  const args = parseCli(USAGE, { ...STAGE_OPTION, out: { type: 'string' } });
  const config = infraConfig(args.stage);
  const clients = awsClients(config);
  const outputs = await getStackOutputs(clients.cloudFormation, config);
  const bucket = outputs.ContentBucketName;
  const root = backupDir(args.out);

  log.step(`Backing up s3://${bucket} → ${root}`);
  const docs: Partial<Record<DocKind, unknown>> = {};
  const manifest = {
    createdAt: toIstIso(new Date()),
    bucket,
    docs: {} as Record<
      string,
      { etag: string; versionId: string | null; lastModified: string | null }
    >,
    media: { files: 0, bytes: 0, missing: [] as string[] },
  };

  for (const kind of DOC_KINDS) {
    const key = DOC_KEYS[kind];
    try {
      const file = await download(clients.s3, bucket, key);
      save(root, key, file.bytes);
      manifest.docs[key] = {
        etag: file.etag,
        versionId: file.versionId,
        lastModified: file.lastModified ? toIstIso(file.lastModified) : null,
      };
      const parsed = safeParseDoc(kind, JSON.parse(new TextDecoder().decode(file.bytes)));
      if (parsed.success) docs[kind] = parsed.data;
      else
        log.warn(`${key} does not validate (${parsed.error.message.split('\n')[0]}); saved as-is.`);
      log.ok(`${key} (${formatBytes(file.bytes.byteLength)})`);
    } catch (e) {
      if (!isNotFound(e)) throw e;
      log.warn(`${key} does not exist in the bucket.`);
    }
  }

  const keys = referencedMediaKeys(docs.settings, docs.gallery, docs.posts);
  log.step(`Downloading ${keys.length} image file(s)`);
  await mapLimit(keys, 6, async (key) => {
    try {
      const file = await download(clients.s3, bucket, key);
      save(root, key, file.bytes);
      manifest.media.files += 1;
      manifest.media.bytes += file.bytes.byteLength;
    } catch (e) {
      if (!isNotFound(e)) throw e;
      manifest.media.missing.push(key);
    }
  });
  manifest.media.missing.sort();
  writeFileSync(join(root, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  log.step('Done');
  log.ok(
    `${Object.keys(manifest.docs).length} document(s), ${manifest.media.files} image file(s), ${formatBytes(manifest.media.bytes)}`,
  );
  if (manifest.media.missing.length) {
    log.warn(
      `${manifest.media.missing.length} referenced image file(s) are missing in the bucket:`,
    );
    manifest.media.missing.slice(0, 20).forEach((k) => log.dim(k));
  }
  log.info(`Saved to ${root}`);
});
