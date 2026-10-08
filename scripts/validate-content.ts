/**
 * npm run validate:content [-- --remote] [--dir <path>] [--stage prod]
 *
 * Checks the three content documents the way the site will read them:
 *   1. each doc parses with the shared zod schema (parseDoc)
 *   2. every image variant a doc references exists (media/…/{w}.{ext})
 *   3. no copy implies permanence (findPermanenceWording) — temporary tattoos only —
 *      except the "Are your tattoos permanent?" FAQ and the footer disclaimer
 *   4. no literal "X–Y" placeholder reaches customers
 * Also lists meta.needsReview (facts the owner still has to confirm).
 * Default source: .local-content/ (or $VICHITRA_CONTENT_DIR). --remote: the content bucket.
 * Exits 1 when there are errors.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { GetObjectCommand, HeadObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import {
  DOC_KEYS,
  DOC_KINDS,
  REVIEW_LABELS,
  WARN_DESIGNS,
  parseDoc,
  type DocKind,
  type DocMap,
} from '@vichitra/shared';
import { localContentDir } from '@vichitra/devkit';
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { awsClients, isNotFound } from './lib/aws.ts';
import { infraConfig } from './lib/config.ts';
import { findCopyProblems, referencedMediaKeys } from './lib/content-check.ts';
import { log, run } from './lib/log.ts';
import { getStackOutputs } from './lib/stack-outputs.ts';
import { mapLimit } from './lib/util.ts';

const USAGE = `
Usage: npm run validate:content [-- --remote] [--dir <path>] [--stage prod]

  (default)  validate .local-content/ (or $VICHITRA_CONTENT_DIR)
  --dir      validate another local folder (same layout: content/*.json, media/**)
  --remote   validate the live content bucket (needs AWS credentials)
`;

/** Where documents and media come from. */
interface Source {
  label: string;
  readDoc(key: string): Promise<string | null>;
  exists(key: string): Promise<boolean>;
}

function localSource(dir: string): Source {
  const path = (key: string) => join(dir, ...key.split('/'));
  return {
    label: dir,
    readDoc: async (key) => (existsSync(path(key)) ? readFileSync(path(key), 'utf8') : null),
    exists: async (key) => existsSync(path(key)),
  };
}

function remoteSource(s3: S3Client, bucket: string): Source {
  return {
    label: `s3://${bucket}`,
    async readDoc(key) {
      try {
        const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        return (await res.Body?.transformToString()) ?? '';
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
    async exists(key) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch (e) {
        if (isNotFound(e)) return false;
        throw e;
      }
    },
  };
}

function zodIssues(e: unknown): string[] {
  const issues = (e as { issues?: { path: PropertyKey[]; message: string }[] }).issues;
  return issues
    ? issues.map((i) => `${i.path.map(String).join('.') || '(root)'}: ${i.message}`)
    : [(e as Error).message];
}

run(async () => {
  const args = parseCli(USAGE, {
    ...STAGE_OPTION,
    remote: { type: 'boolean', default: false },
    dir: { type: 'string' },
  });

  let source: Source;
  if (args.remote) {
    const config = infraConfig(args.stage);
    const clients = awsClients(config);
    const outputs = await getStackOutputs(clients.cloudFormation, config);
    source = remoteSource(clients.s3, outputs.ContentBucketName);
  } else source = localSource(args.dir ? resolve(args.dir) : localContentDir());

  log.step(`Validating content in ${source.label}`);
  const errors: string[] = [];
  const warnings: string[] = [];
  const docs: Partial<DocMap> = {};
  /** Parsed doc, or the raw JSON when it does not validate (copy and media checks still run on it). */
  const checked: Partial<Record<DocKind, unknown>> = {};

  for (const kind of DOC_KINDS) {
    const key = DOC_KEYS[kind];
    const text = await source.readDoc(key);
    if (text === null) {
      errors.push(`${key}: missing`);
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch (e) {
      errors.push(`${key}: not valid JSON (${(e as Error).message})`);
      continue;
    }
    try {
      (docs as Record<DocKind, unknown>)[kind] = checked[kind] = parseDoc(kind, raw);
      log.ok(`${key} is valid`);
    } catch (e) {
      checked[kind] = raw;
      for (const issue of zodIssues(e)) errors.push(`${key}: ${issue}`);
    }
  }

  // Images: every referenced variant must exist (a missing one renders as a broken image).
  const mediaKeys = referencedMediaKeys(checked.settings, checked.gallery, checked.posts);
  const present = await mapLimit(mediaKeys, 8, (key) => source.exists(key));
  const missing = mediaKeys.filter((_, i) => !present[i]);
  for (const key of missing) errors.push(`missing image file: ${key}`);
  log.info(
    `${mediaKeys.length - missing.length}/${mediaKeys.length} referenced image files present`,
  );

  // Copy rules: temporary tattoos only; no literal placeholders.
  for (const kind of DOC_KINDS) {
    if (checked[kind] === undefined) continue;
    for (const p of findCopyProblems(kind, checked[kind]))
      errors.push(
        `${DOC_KEYS[kind]} ${p.path}: ${p.kind === 'permanence' ? 'implies permanence' : 'placeholder'} — ${p.detail}`,
      );
  }

  const designs = docs.gallery?.designs.length ?? 0;
  if (designs >= WARN_DESIGNS)
    warnings.push(`gallery has ${designs} designs (page weight grows; hard cap 800).`);

  const review = docs.settings?.meta.needsReview ?? [];
  if (review.length) {
    log.step(`${review.length} detail(s) still need the owner's confirmation (meta.needsReview)`);
    for (const path of review) log.info(`• ${REVIEW_LABELS[path] ?? path}`);
  }

  for (const w of warnings) log.warn(w);
  if (errors.length) {
    log.step(`${errors.length} error(s)`);
    for (const e of errors) log.error(e);
    process.exitCode = 1;
  } else log.step('Content is valid');
});
