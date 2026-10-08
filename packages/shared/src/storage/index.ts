/**
 * The admin talks to content through this tiny file interface. There is no database:
 * implementations are S3 (production), the devkit file server (local dev) and an
 * in-memory map (unit tests). JSON writes are conditional on the ETag so two devices
 * can never silently overwrite each other.
 */

export interface StoredJson {
  data: unknown;
  etag: string;
}

export interface PutJsonOptions {
  /** Write only if the stored file still has this ETag. */
  ifMatch?: string;
  /** '*' = create only (fail if the file exists). */
  ifNoneMatch?: '*';
  cacheControl?: string;
}

export interface PutFileOptions {
  contentType: string;
  cacheControl: string;
}

export interface ContentStore {
  /** null when the file does not exist (S3 returns 403 without ListBucket — treated the same). */
  getJson(key: string): Promise<StoredJson | null>;
  /** Exactly one of ifMatch / ifNoneMatch is required. Returns the new ETag. */
  putJson(key: string, data: unknown, options: PutJsonOptions): Promise<{ etag: string }>;
  /** Media files are create-only (keys are never reused). */
  putFile(key: string, body: Blob | Uint8Array, options: PutFileOptions): Promise<void>;
  deleteFile(key: string): Promise<void>;
  /** Public URL for a key (for previews in the admin). */
  publicUrl(key: string): string;
}

export type ContentStoreErrorCode =
  | 'precondition-failed'
  | 'deleted-elsewhere'
  | 'already-exists'
  | 'access-denied'
  | 'network'
  | 'unknown';

export class ContentStoreError extends Error {
  readonly code: ContentStoreErrorCode;
  readonly status?: number;
  constructor(code: ContentStoreErrorCode, message: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
    this.name = 'ContentStoreError';
  }
}

export const isConflict = (e: unknown): e is ContentStoreError =>
  e instanceof ContentStoreError &&
  (e.code === 'precondition-failed' || e.code === 'deleted-elsewhere');

export function serializeJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

function requireCondition(options: PutJsonOptions): void {
  if (!options.ifMatch && options.ifNoneMatch !== '*')
    throw new ContentStoreError('unknown', 'putJson requires ifMatch or ifNoneMatch');
}

/** In-memory ContentStore for unit tests. Behaves like S3 conditional writes. */
export class MemoryContentStore implements ContentStore {
  private readonly json = new Map<string, { text: string; etag: string }>();
  readonly files = new Map<string, { size: number; contentType: string; cacheControl: string }>();
  private version = 0;

  private readonly baseUrl: string;
  constructor(baseUrl = 'http://localhost/') {
    this.baseUrl = baseUrl;
  }

  async getJson(key: string): Promise<StoredJson | null> {
    const hit = this.json.get(key);
    return hit ? { data: JSON.parse(hit.text) as unknown, etag: hit.etag } : null;
  }

  async putJson(key: string, data: unknown, options: PutJsonOptions): Promise<{ etag: string }> {
    requireCondition(options);
    const current = this.json.get(key);
    if (options.ifNoneMatch === '*' && current)
      throw new ContentStoreError('already-exists', `${key} already exists`, 412);
    if (options.ifMatch) {
      if (!current)
        throw new ContentStoreError('deleted-elsewhere', `${key} no longer exists`, 404);
      if (current.etag !== options.ifMatch)
        throw new ContentStoreError('precondition-failed', `${key} changed elsewhere`, 412);
    }
    const etag = `"m${++this.version}"`;
    this.json.set(key, { text: serializeJson(data), etag });
    return { etag };
  }

  async putFile(key: string, body: Blob | Uint8Array, options: PutFileOptions): Promise<void> {
    if (this.files.has(key))
      throw new ContentStoreError('already-exists', `${key} already exists`, 412);
    const size = body instanceof Uint8Array ? body.byteLength : body.size;
    this.files.set(key, {
      size,
      contentType: options.contentType,
      cacheControl: options.cacheControl,
    });
  }

  async deleteFile(key: string): Promise<void> {
    this.files.delete(key);
  }

  publicUrl(key: string): string {
    return `${this.baseUrl}${key}`;
  }

  /** Test helper: simulate an edit from another device. */
  async externalWrite(key: string, data: unknown): Promise<void> {
    this.json.set(key, { text: serializeJson(data), etag: `"x${++this.version}"` });
  }
}
