import { docUrl, safeParseDoc, type DocKind, type DocMap } from '@vichitra/shared';

/**
 * Content loading for the public site. There is no API: the site fetches the three JSON
 * files the admin writes. Resilience ladder per document:
 *   1. network  — fetched with cache:'no-cache' (revalidates by ETag) and zod-validated
 *   2. cache    — the last good copy in localStorage ('vi:doc:<kind>')
 *   3. seed     — the bundled production seed (dynamic import, so it costs nothing normally)
 * A bad or half-written file never replaces a good cached copy.
 */
export type DocSource = 'network' | 'cache' | 'seed';

export interface LoadedDoc<K extends DocKind> {
  data: DocMap[K];
  source: DocSource;
}

/** The subset of Web Storage this module needs (lets tests pass a Map-backed fake). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface LoadDeps {
  fetch: typeof fetch;
  storage: KeyValueStore | null;
  /** Bundled seed (production: () => import('@vichitra/shared/seed').then(m => m.seedDocs())). */
  seed: () => Promise<DocMap>;
  /** Give up on the network after this long (slow 4G): default 10s. */
  timeoutMs?: number;
}

export const docCacheKey = (kind: DocKind) => `vi:doc:${kind}`;

/** Validate untrusted JSON; null when it does not match the schema. */
export function validateDoc<K extends DocKind>(kind: K, raw: unknown): DocMap[K] | null {
  const result = safeParseDoc(kind, raw);
  return result.success ? result.data : null;
}

/** Last good copy from storage (re-validated, so an older build's cache can't break us). */
export function readCachedDoc<K extends DocKind>(
  kind: K,
  storage: KeyValueStore | null,
): DocMap[K] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(docCacheKey(kind));
    return raw ? validateDoc(kind, JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

export function writeCachedDoc<K extends DocKind>(
  kind: K,
  data: DocMap[K],
  storage: KeyValueStore | null,
): void {
  try {
    storage?.setItem(docCacheKey(kind), JSON.stringify(data));
  } catch {
    /* quota or blocked storage: the site still works, just without the offline copy */
  }
}

/** Fetch + validate one document. Resolves null on any failure (network, HTTP, JSON, schema). */
export async function fetchDoc<K extends DocKind>(
  kind: K,
  deps: LoadDeps,
): Promise<DocMap[K] | null> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), deps.timeoutMs ?? 10_000) : null;
  try {
    const res = await deps.fetch(docUrl(kind), {
      cache: 'no-cache',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    return validateDoc(kind, (await res.json()) as unknown);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Load a document through the resilience ladder. A fresh network copy is written to the
 * cache; a failed or invalid fetch falls back to the cache, then to the seed.
 */
export async function loadDoc<K extends DocKind>(kind: K, deps: LoadDeps): Promise<LoadedDoc<K>> {
  const fresh = await fetchDoc(kind, deps);
  if (fresh) {
    writeCachedDoc(kind, fresh, deps.storage);
    return { data: fresh, source: 'network' };
  }
  const cached = readCachedDoc(kind, deps.storage);
  if (cached) return { data: cached, source: 'cache' };
  const seed = await deps.seed();
  return { data: seed[kind] as DocMap[K], source: 'seed' };
}

/** Production dependencies (browser). */
export function browserDeps(): LoadDeps {
  let storage: KeyValueStore | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  return {
    fetch: (...args) => window.fetch(...args),
    storage,
    seed: () => import('@vichitra/shared/seed').then((m) => m.seedDocs()),
  };
}
