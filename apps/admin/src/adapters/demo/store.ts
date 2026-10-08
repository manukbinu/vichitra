import {
  ContentStoreError,
  serializeJson,
  type ContentStore,
  type PutFileOptions,
  type PutJsonOptions,
  type StoredJson,
} from '@vichitra/shared';

/**
 * DEMO-ONLY ContentStore for the hosted client preview (no AWS, no server). Same
 * conditional-write semantics as S3, but everything lives in THIS browser:
 *   - JSON docs: localStorage, falling back to the read-only copy bundled with the build
 *     (`/content/*.json`, ETag '"seed"').
 *   - Uploaded files: IndexedDB, previewed through object URLs. Bundled demo media is
 *     served from the same origin.
 * Nothing reaches the public site. Only built when VITE_ADMIN_DEMO=true.
 */
const PREFIX = 'vi-demo:json:';
const DB_NAME = 'vi-demo';
const FILES = 'files';
const SEED_ETAG = '"seed"';

interface StoredText {
  text: string;
  etag: string;
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(FILES);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idb<T>(
  db: IDBDatabase | null,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  if (!db) return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    const req = run(db.transaction(FILES, mode).objectStore(FILES));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB error'));
  });
}

export class DemoContentStore implements ContentStore {
  private readonly urls = new Map<string, string>();
  private readonly memory = new Map<string, StoredText>();

  private constructor(private readonly db: IDBDatabase | null) {}

  /** Opens IndexedDB and restores previews for files uploaded in earlier visits. */
  static async create(): Promise<DemoContentStore> {
    const store = new DemoContentStore(await openDb());
    const keys = (await idb(store.db, 'readonly', (s) => s.getAllKeys())) ?? [];
    for (const key of keys) {
      const blob = await idb<Blob>(store.db, 'readonly', (s) => s.get(key) as IDBRequest<Blob>);
      if (blob) store.urls.set(String(key), URL.createObjectURL(blob));
    }
    return store;
  }

  private readLocal(key: string): StoredText | null {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw) return JSON.parse(raw) as StoredText;
    } catch {
      /* blocked storage: fall back to memory */
    }
    return this.memory.get(key) ?? null;
  }

  private writeLocal(key: string, value: StoredText): void {
    this.memory.set(key, value);
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* quota or blocked storage: keep the in-memory copy for this visit */
    }
  }

  private async readSeed(key: string): Promise<StoredText | null> {
    let res: Response;
    try {
      res = await fetch(`/${key}`, { cache: 'no-cache' });
    } catch {
      throw new ContentStoreError('network', 'Could not load the demo content.');
    }
    if (!res.ok || !res.headers.get('Content-Type')?.includes('json')) return null;
    return { text: await res.text(), etag: SEED_ETAG };
  }

  private async current(key: string): Promise<StoredText | null> {
    return this.readLocal(key) ?? (await this.readSeed(key));
  }

  async getJson(key: string): Promise<StoredJson | null> {
    const hit = await this.current(key);
    return hit ? { data: JSON.parse(hit.text) as unknown, etag: hit.etag } : null;
  }

  async putJson(key: string, data: unknown, options: PutJsonOptions): Promise<{ etag: string }> {
    if (!options.ifMatch && options.ifNoneMatch !== '*')
      throw new ContentStoreError('unknown', 'putJson requires ifMatch or ifNoneMatch');
    const current = await this.current(key);
    if (options.ifNoneMatch === '*' && current)
      throw new ContentStoreError('already-exists', `${key} already exists`, 412);
    if (options.ifMatch) {
      if (!current)
        throw new ContentStoreError('deleted-elsewhere', `${key} no longer exists`, 404);
      if (current.etag !== options.ifMatch)
        throw new ContentStoreError('precondition-failed', `${key} changed elsewhere`, 412);
    }
    const etag = `"d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}"`;
    this.writeLocal(key, { text: serializeJson(data), etag });
    return { etag };
  }

  async putFile(key: string, body: Blob | Uint8Array, options: PutFileOptions): Promise<void> {
    if (this.urls.has(key))
      throw new ContentStoreError('already-exists', `${key} already exists`, 412);
    const blob =
      body instanceof Uint8Array
        ? new Blob([body as Uint8Array<ArrayBuffer>], { type: options.contentType })
        : body;
    try {
      await idb(this.db, 'readwrite', (s) => s.put(blob, key));
    } catch {
      /* storage full: the preview still works for this visit */
    }
    this.urls.set(key, URL.createObjectURL(blob));
  }

  async deleteFile(key: string): Promise<void> {
    const url = this.urls.get(key);
    if (url) URL.revokeObjectURL(url);
    this.urls.delete(key);
    try {
      await idb(this.db, 'readwrite', (s) => s.delete(key));
    } catch {
      /* ignore */
    }
  }

  publicUrl(key: string): string {
    return this.urls.get(key) ?? `/${key}`;
  }
}
