import { describe, expect, it, vi } from 'vitest';
import { seedDocs } from '@vichitra/shared/seed';
import {
  docCacheKey,
  loadDoc,
  readCachedDoc,
  type KeyValueStore,
  type LoadDeps,
} from '@/content/load.ts';

function memoryStorage(
  initial: Record<string, string> = {},
): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

function deps(fetchImpl: typeof fetch, storage: KeyValueStore | null): LoadDeps {
  return { fetch: fetchImpl, storage, seed: () => Promise.resolve(seedDocs()), timeoutMs: 500 };
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('content loading ladder', () => {
  it('fetches with cache:no-cache, validates and stores the last good copy', async () => {
    const good = structuredClone(seedDocs().settings);
    good.brand.tagline = 'Fresh from the network';
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(good));
    const storage = memoryStorage();
    const result = await loadDoc('settings', deps(fetchMock, storage));
    expect(result.source).toBe('network');
    expect(result.data.brand.tagline).toBe('Fresh from the network');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/content/settings.json');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: 'no-cache' });
    expect(readCachedDoc('settings', storage)?.brand.tagline).toBe('Fresh from the network');
  });

  it('falls back to the bundled seed when the fetch fails and nothing is cached', async () => {
    const failing = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'));
    const result = await loadDoc('settings', deps(failing, memoryStorage()));
    expect(result.source).toBe('seed');
    expect(result.data.contact.whatsappNumber).toBe(seedDocs().settings.contact.whatsappNumber);
  });

  it('falls back to the seed with no storage at all (private mode)', async () => {
    const http500 = vi.fn<typeof fetch>().mockResolvedValue(new Response('oops', { status: 500 }));
    expect((await loadDoc('posts', deps(http500, null))).source).toBe('seed');
  });

  it('keeps the last good copy when the network returns bad JSON or an invalid doc', async () => {
    const lastGood = structuredClone(seedDocs().settings);
    lastGood.brand.tagline = 'Last good';
    const storage = memoryStorage({ [docCacheKey('settings')]: JSON.stringify(lastGood) });

    const badJson = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse('{"schemaVersion": 1, "brand": '));
    const r1 = await loadDoc('settings', deps(badJson, storage));
    expect(r1).toMatchObject({ source: 'cache' });
    expect(r1.data.brand.tagline).toBe('Last good');

    const invalid = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ schemaVersion: 1, brand: {} }));
    const r2 = await loadDoc('settings', deps(invalid, storage));
    expect(r2.data.brand.tagline).toBe('Last good');
    // The broken file never overwrote the cache.
    expect(readCachedDoc('settings', storage)?.brand.tagline).toBe('Last good');
  });

  it('ignores a corrupted cache entry', async () => {
    const storage = memoryStorage({ [docCacheKey('posts')]: 'not json' });
    expect(readCachedDoc('posts', storage)).toBeNull();
    const failing = vi.fn<typeof fetch>().mockRejectedValue(new Error('x'));
    expect((await loadDoc('posts', deps(failing, storage))).source).toBe('seed');
  });
});
