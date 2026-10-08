import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import mime from 'mime-types';
import { CACHE_CONTROL } from '@vichitra/shared';
import { toPosixKey } from './paths.ts';
import { md5Etag } from './util.ts';

/**
 * Pure planning for static-site uploads (unit-tested in infra/test/scripts.test.ts):
 * which key, content type, Cache-Control and upload order each built file gets.
 */
export interface UploadFile {
  key: string;
  body: Uint8Array;
  contentType: string;
  cacheControl: string;
  /** Quoted MD5, comparable to the S3 ETag of a single-part upload. */
  etag: string;
  /** Upload wave; waves run strictly in order (index.html is alone in the last one). */
  tier: number;
}

/** Served from the content bucket by CloudFront — never upload build files there. */
export const RESERVED_PREFIXES = ['content/', 'media/'] as const;

/** Every file under `root`, keyed by its POSIX path relative to root (Windows-safe). */
export function readDirFiles(root: string): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile())
        files.set(toPosixKey(relative(root, full)), new Uint8Array(readFileSync(full)));
    }
  };
  walk(root);
  return files;
}

const isHtml = (key: string) => key.endsWith('.html');
const NO_CACHE_FILES = new Set(['config.json', 'robots.txt', 'sitemap.xml']);

export function cacheControlFor(key: string): string {
  if (key.startsWith('assets/')) return CACHE_CONTROL.immutable;
  if (isHtml(key) || NO_CACHE_FILES.has(key)) return CACHE_CONTROL.html;
  return CACHE_CONTROL.unhashed;
}

export function contentTypeFor(key: string): string {
  return mime.contentType(extname(key)) || 'application/octet-stream';
}

/** assets/** → other files → config.json → HTML shells → index.html (last, so it never points at missing assets). */
export function uploadTier(key: string): number {
  if (key === 'index.html') return 4;
  if (isHtml(key)) return 3;
  if (key === 'config.json') return 2;
  if (key.startsWith('assets/')) return 0;
  return 1;
}

export function planUpload(files: ReadonlyMap<string, Uint8Array | string>): UploadFile[] {
  const plan: UploadFile[] = [];
  for (const [key, raw] of files) {
    if (RESERVED_PREFIXES.some((p) => key.startsWith(p))) continue;
    const body = typeof raw === 'string' ? new TextEncoder().encode(raw) : raw;
    plan.push({
      key,
      body,
      contentType: contentTypeFor(key),
      cacheControl: cacheControlFor(key),
      etag: md5Etag(body),
      tier: uploadTier(key),
    });
  }
  return plan.sort((a, b) => a.tier - b.tier || a.key.localeCompare(b.key));
}

export const PRUNE_AFTER_DAYS = 30;

/** Old hashed assets no longer in the build, older than `days` (cached HTML may still reference newer ones). */
export function pruneCandidates(
  existing: readonly { key: string; lastModified?: Date }[],
  keep: ReadonlySet<string>,
  now: Date = new Date(),
  days = PRUNE_AFTER_DAYS,
): string[] {
  const cutoff = now.getTime() - days * 86_400_000;
  return existing
    .filter((o) => o.key.startsWith('assets/') && !keep.has(o.key))
    .filter((o) => (o.lastModified?.getTime() ?? now.getTime()) < cutoff)
    .map((o) => o.key)
    .sort();
}
