/**
 * npm run content:restore -- --doc settings --list
 * npm run content:restore -- --doc settings --version <versionId> [--yes]
 * npm run content:restore -- --doc settings --file backups/2026-10-08/content/settings.json [--yes]
 *
 * Every admin save is a new S3 object version (the bucket is versioned; old versions
 * expire by lifecycle rule). Restoring copies an old version back as the newest one:
 * validated with the shared schema first, written with If-Match on the current ETag
 * (so a concurrent admin save is never clobbered), then /content/* is invalidated.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectVersionsCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import {
  CACHE_CONTROL,
  CONTENT_INVALIDATION_PATH,
  DOC_KEYS,
  DOC_KINDS,
  parseDoc,
  toIstIso,
  type DocKind,
} from '@vichitra/shared';
import { STAGE_OPTION, oneOf, parseCli } from './lib/args.ts';
import { awsClients, invalidate, isNotFound, isPreconditionFailed } from './lib/aws.ts';
import { infraConfig } from './lib/config.ts';
import { confirm, fail, log, run } from './lib/log.ts';
import { getStackOutputs } from './lib/stack-outputs.ts';
import { formatBytes } from './lib/util.ts';

const USAGE = `
Usage: npm run content:restore -- --doc <settings|gallery|posts> --list [--limit 30]
       npm run content:restore -- --doc <settings|gallery|posts> --version <versionId> [--yes]
       npm run content:restore -- --doc <settings|gallery|posts> --file <backup.json> [--yes]

  --list      show the stored versions of the document (newest first)
  --version   restore that S3 version as the current document
  --file      restore from a local file (e.g. one saved by backup:pull)
  --yes       do not ask for confirmation
  --stage     infra/config/<stage>.json to use (default prod)
`;

async function listVersions(s3: S3Client, bucket: string, key: string, limit: number) {
  type Row = { id: string; date?: Date; size?: number; latest: boolean; deleted: boolean };
  const rows: Row[] = [];
  let keyMarker: string | undefined;
  let versionMarker: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectVersionsCommand({
        Bucket: bucket,
        Prefix: key,
        KeyMarker: keyMarker,
        VersionIdMarker: versionMarker,
      }),
    );
    for (const v of page.Versions ?? [])
      if (v.Key === key)
        rows.push({
          id: v.VersionId ?? 'null',
          date: v.LastModified,
          size: v.Size,
          latest: !!v.IsLatest,
          deleted: false,
        });
    for (const m of page.DeleteMarkers ?? [])
      if (m.Key === key)
        rows.push({
          id: m.VersionId ?? 'null',
          date: m.LastModified,
          latest: !!m.IsLatest,
          deleted: true,
        });
    keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
    versionMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined;
  } while (keyMarker);

  rows.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
  if (!rows.length) return log.warn(`No versions of ${key} found.`);
  log.table([
    ['Version id', 'Saved (IST)', 'Size', ''],
    ...rows
      .slice(0, limit)
      .map((r) => [
        r.id,
        r.date ? toIstIso(r.date).replace('T', ' ').slice(0, 19) : '?',
        r.deleted ? '—' : formatBytes(r.size ?? 0),
        [r.latest ? 'current' : '', r.deleted ? 'deleted' : ''].filter(Boolean).join(', '),
      ]),
  ]);
  if (rows.length > limit)
    log.dim(`…${rows.length - limit} older version(s) not shown (use --limit).`);
  log.info('Restore one with: npm run content:restore -- --doc <doc> --version <Version id>');
}

/** ETag of the current object, or null when the key is missing / deleted (delete marker). */
async function currentEtag(s3: S3Client, bucket: string, key: string): Promise<string | null> {
  try {
    return (await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))).ETag ?? null;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

function validate(kind: DocKind, text: string, source: string) {
  try {
    return parseDoc(kind, JSON.parse(text));
  } catch (e) {
    const issues = (e as { issues?: { path: PropertyKey[]; message: string }[] }).issues;
    const detail = issues
      ? issues
          .slice(0, 10)
          .map((i) => `    ${i.path.map(String).join('.') || '(root)'}: ${i.message}`)
          .join('\n')
      : `    ${(e as Error).message}`;
    return fail(`${source} is not a valid ${kind}.json — nothing was restored:\n${detail}`);
  }
}

run(async () => {
  const args = parseCli(USAGE, {
    ...STAGE_OPTION,
    doc: { type: 'string' },
    list: { type: 'boolean', default: false },
    version: { type: 'string' },
    file: { type: 'string' },
    limit: { type: 'string', default: '30' },
    yes: { type: 'boolean', default: false },
  });
  const kind = oneOf('doc', args.doc, DOC_KINDS);
  const modes = [args.list, !!args.version, !!args.file].filter(Boolean).length;
  if (modes !== 1) fail(`Choose exactly one of --list, --version or --file.\n${USAGE}`);

  const config = infraConfig(args.stage);
  const clients = awsClients(config);
  const outputs = await getStackOutputs(clients.cloudFormation, config);
  const bucket = outputs.ContentBucketName;
  const key = DOC_KEYS[kind];

  if (args.list) {
    log.step(`Versions of s3://${bucket}/${key}`);
    return listVersions(
      clients.s3,
      bucket,
      key,
      Math.max(1, Number.parseInt(args.limit, 10) || 30),
    );
  }

  let text: string;
  let source: string;
  if (args.version) {
    source = `version ${args.version}`;
    try {
      const res = await clients.s3.send(
        new GetObjectCommand({ Bucket: bucket, Key: key, VersionId: args.version }),
      );
      text = (await res.Body?.transformToString()) ?? '';
    } catch (e) {
      if (isNotFound(e) || /version/i.test((e as Error).message))
        fail(
          `Version ${args.version} of ${key} was not found (or is a delete marker). Use --list.`,
        );
      throw e;
    }
  } else {
    const file = resolve(args.file as string);
    source = file;
    try {
      text = readFileSync(file, 'utf8');
    } catch (e) {
      return fail(`Cannot read ${file}: ${(e as Error).message}`);
    }
  }

  const doc = validate(kind, text, source);
  const etag = await currentEtag(clients.s3, bucket, key);
  log.step(`Restore ${key}`);
  log.info(`From:    ${source} (saved ${doc.updatedAt} by ${doc.updatedBy || 'unknown'})`);
  log.info(
    `Current: ${etag ? `ETag ${etag}` : 'missing / deleted'} — it stays available as an older version.`,
  );
  if (!(await confirm('Make this the live version?', args.yes)))
    return log.info('Cancelled; nothing changed.');

  try {
    const result = await clients.s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: text,
        ContentType: 'application/json; charset=utf-8',
        CacheControl: CACHE_CONTROL.contentJson,
        ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
      }),
    );
    log.ok(`Restored ${key} (new version ${result.VersionId ?? '?'})`);
  } catch (e) {
    if (isPreconditionFailed(e))
      fail(
        `${key} changed while restoring (someone saved in the admin). Nothing was overwritten — run again.`,
      );
    throw e;
  }
  await invalidate(clients.cloudFront, outputs.SiteDistributionId, [CONTENT_INVALIDATION_PATH]);
  log.info('Admins with the editor open should reload it before saving again.');
});
