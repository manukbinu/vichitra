import { describe, expect, it } from 'vitest';
import { ContentStoreError, type ContentStore } from '../storage/index.ts';

/**
 * Shared behaviour every ContentStore must have (S3, devkit file store, memory).
 * Mirrors S3 conditional writes: If-Match → 412 on mismatch, 404 when deleted;
 * If-None-Match:* → 412 when the key exists.
 */
export function runContentStoreContract(
  name: string,
  makeStore: () => Promise<ContentStore> | ContentStore,
) {
  describe(`ContentStore contract: ${name}`, () => {
    it('returns null for a missing JSON file', async () => {
      const store = await makeStore();
      expect(await store.getJson('content/missing.json')).toBeNull();
    });

    it('creates with If-None-Match and refuses a second create', async () => {
      const store = await makeStore();
      const { etag } = await store.putJson('content/a.json', { v: 1 }, { ifNoneMatch: '*' });
      expect(etag).toBeTruthy();
      await expect(
        store.putJson('content/a.json', { v: 2 }, { ifNoneMatch: '*' }),
      ).rejects.toMatchObject({
        code: 'already-exists',
      });
      expect((await store.getJson('content/a.json'))?.data).toEqual({ v: 1 });
    });

    it('updates with the current ETag and rejects a stale one', async () => {
      const store = await makeStore();
      const first = await store.putJson('content/b.json', { v: 1 }, { ifNoneMatch: '*' });
      const second = await store.putJson('content/b.json', { v: 2 }, { ifMatch: first.etag });
      expect(second.etag).not.toEqual(first.etag);
      const stale = store.putJson('content/b.json', { v: 3 }, { ifMatch: first.etag });
      await expect(stale).rejects.toBeInstanceOf(ContentStoreError);
      await expect(stale).rejects.toMatchObject({ code: 'precondition-failed' });
      const got = await store.getJson('content/b.json');
      expect(got).toEqual({ data: { v: 2 }, etag: second.etag });
    });

    it('requires a condition on JSON writes', async () => {
      const store = await makeStore();
      await expect(store.putJson('content/c.json', { v: 1 }, {})).rejects.toBeInstanceOf(
        ContentStoreError,
      );
    });

    it('stores, refuses to overwrite and deletes media files', async () => {
      const store = await makeStore();
      const body = new Uint8Array([1, 2, 3]);
      const opts = {
        contentType: 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      };
      await store.putFile('media/designs/20261008-abcdefghij/480.webp', body, opts);
      await expect(
        store.putFile('media/designs/20261008-abcdefghij/480.webp', body, opts),
      ).rejects.toMatchObject({ code: 'already-exists' });
      await store.deleteFile('media/designs/20261008-abcdefghij/480.webp');
      await store.putFile('media/designs/20261008-abcdefghij/480.webp', body, opts);
    });

    it('builds public URLs from keys', async () => {
      const store = await makeStore();
      expect(store.publicUrl('media/x/1.webp')).toMatch(/media\/x\/1\.webp$/);
    });
  });
}
