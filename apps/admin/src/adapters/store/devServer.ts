import {
  ContentStoreError,
  serializeJson,
  type ContentStoreErrorCode,
  type ContentStore,
  type PutFileOptions,
  type PutJsonOptions,
  type StoredJson,
} from '@vichitra/shared';

/**
 * DEV-ONLY ContentStore over the devkit HTTP API (see the header of
 * packages/devkit/src/plugin.ts). Same semantics as S3: ETags, If-Match → 412,
 * If-None-Match:* → 412 when the file exists, 404 when deleted.
 */
const CODES: readonly ContentStoreErrorCode[] = [
  'precondition-failed',
  'deleted-elsewhere',
  'already-exists',
  'access-denied',
  'network',
  'unknown',
];

export class DevServerContentStore implements ContentStore {
  constructor(private readonly origin = '') {}

  private url(path: string, key?: string): string {
    return `${this.origin}/__local/${path}${key === undefined ? '' : `?key=${encodeURIComponent(key)}`}`;
  }

  private async request(input: string, init?: RequestInit): Promise<Response> {
    try {
      return await fetch(input, { cache: 'no-store', ...init });
    } catch {
      throw new ContentStoreError(
        'network',
        'The local dev server is not reachable. Is `npm run dev` running?',
      );
    }
  }

  private async fail(res: Response): Promise<never> {
    let body: { code?: string; message?: string } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      /* not JSON */
    }
    const code =
      CODES.find((c) => c === body.code) ?? (res.status === 403 ? 'access-denied' : 'unknown');
    throw new ContentStoreError(
      code,
      body.message ?? `Local server error ${res.status}`,
      res.status,
    );
  }

  async getJson(key: string): Promise<StoredJson | null> {
    const res = await this.request(this.url('json', key));
    if (res.status === 404) return null;
    if (!res.ok) return this.fail(res);
    return { data: (await res.json()) as unknown, etag: res.headers.get('ETag') ?? '' };
  }

  async putJson(key: string, data: unknown, options: PutJsonOptions): Promise<{ etag: string }> {
    if (!options.ifMatch && options.ifNoneMatch !== '*')
      throw new ContentStoreError('unknown', 'putJson requires ifMatch or ifNoneMatch');
    const headers: Record<string, string> = { 'Content-Type': 'application/json; charset=utf-8' };
    if (options.ifMatch) headers['If-Match'] = options.ifMatch;
    else headers['If-None-Match'] = '*';
    const res = await this.request(this.url('json', key), {
      method: 'PUT',
      headers,
      body: serializeJson(data),
    });
    if (!res.ok) return this.fail(res);
    const body = (await res.json()) as { etag?: string };
    return { etag: res.headers.get('ETag') ?? body.etag ?? '' };
  }

  async putFile(key: string, body: Blob | Uint8Array, options: PutFileOptions): Promise<void> {
    const res = await this.request(this.url('file', key), {
      method: 'PUT',
      headers: { 'Content-Type': options.contentType, 'Cache-Control': options.cacheControl },
      body: body instanceof Uint8Array ? new Blob([body as Uint8Array<ArrayBuffer>]) : body,
    });
    if (!res.ok) return this.fail(res);
  }

  async deleteFile(key: string): Promise<void> {
    const res = await this.request(this.url('file', key), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) return this.fail(res);
  }

  /** Same origin: the admin dev server also serves /media/* from .local-content/. */
  publicUrl(key: string): string {
    return `${this.origin}/${key}`;
  }
}
