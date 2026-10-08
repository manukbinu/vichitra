import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ContentStoreError,
  serializeJson,
  type ContentStore,
  type PutFileOptions,
  type PutJsonOptions,
  type StoredJson,
} from '@vichitra/shared';

/** Repo root (packages/devkit/src → ../../..). */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Where local content lives. Override with VICHITRA_CONTENT_DIR (e2e uses .e2e-content). */
export function localContentDir(): string {
  return resolve(REPO_ROOT, process.env.VICHITRA_CONTENT_DIR ?? '.local-content');
}

const KEY_PATTERN =
  /^(content\/[a-z]+\.json|media\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+)$/;

/** Validate a content key and resolve it under `root` (no traversal, no backslashes). */
export function resolveKey(root: string, key: string): string {
  if (!KEY_PATTERN.test(key) || key.includes('..'))
    throw new ContentStoreError('access-denied', `Invalid key: ${key}`, 400);
  const full = resolve(root, ...key.split('/'));
  if (!full.startsWith(root + sep))
    throw new ContentStoreError('access-denied', `Invalid key: ${key}`, 400);
  return full;
}

export const md5Etag = (bytes: Uint8Array | string) =>
  `"${createHash('md5').update(bytes).digest('hex')}"`;

/**
 * Filesystem ContentStore with S3 semantics (MD5 ETags, If-Match → 412, missing → 404,
 * If-None-Match:* → 412 when the file exists). Used by the devkit HTTP API and tests.
 */
export class LocalFileStore implements ContentStore {
  readonly root: string;
  private readonly baseUrl: string;
  constructor(root: string = localContentDir(), baseUrl = 'http://localhost:5173/') {
    this.root = root;
    this.baseUrl = baseUrl;
  }

  async getJson(key: string): Promise<StoredJson | null> {
    const file = resolveKey(this.root, key);
    if (!existsSync(file)) return null;
    const text = readFileSync(file, 'utf8');
    return { data: JSON.parse(text) as unknown, etag: md5Etag(text) };
  }

  async putJson(key: string, data: unknown, options: PutJsonOptions): Promise<{ etag: string }> {
    const file = resolveKey(this.root, key);
    if (!options.ifMatch && options.ifNoneMatch !== '*')
      throw new ContentStoreError('unknown', 'putJson requires ifMatch or ifNoneMatch', 400);
    const exists = existsSync(file);
    if (options.ifNoneMatch === '*' && exists)
      throw new ContentStoreError('already-exists', `${key} already exists`, 412);
    if (options.ifMatch) {
      if (!exists) throw new ContentStoreError('deleted-elsewhere', `${key} no longer exists`, 404);
      if (md5Etag(readFileSync(file, 'utf8')) !== options.ifMatch)
        throw new ContentStoreError('precondition-failed', `${key} changed elsewhere`, 412);
    }
    const text = serializeJson(data);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return { etag: md5Etag(text) };
  }

  async putFile(key: string, body: Blob | Uint8Array, _options: PutFileOptions): Promise<void> {
    const file = resolveKey(this.root, key);
    if (existsSync(file))
      throw new ContentStoreError('already-exists', `${key} already exists`, 412);
    const bytes = body instanceof Uint8Array ? body : new Uint8Array(await body.arrayBuffer());
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }

  async deleteFile(key: string): Promise<void> {
    rmSync(resolveKey(this.root, key), { force: true });
  }

  publicUrl(key: string): string {
    return `${this.baseUrl}${key}`;
  }
}
