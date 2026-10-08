import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { CACHE_CONTROL, ContentStoreError } from '@vichitra/shared';
import { S3ContentStore } from '@/adapters/store/s3';

const s3 = mockClient(S3Client);

function s3Error(name: string, status: number | undefined, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: status } });
}

function makeStore() {
  const client = new S3Client({
    region: 'ap-south-1',
    credentials: { accessKeyId: 'a', secretAccessKey: 'b' },
  });
  return new S3ContentStore(client, 'bucket', 'https://example.cloudfront.net/');
}

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'ok';
  } catch (e) {
    expect(e).toBeInstanceOf(ContentStoreError);
    return (e as ContentStoreError).code;
  }
}

beforeEach(() => s3.reset());

describe('S3ContentStore', () => {
  it('reads JSON with no-store and returns the ETag', async () => {
    s3.on(GetObjectCommand).resolves({
      ETag: '"abc"',
      Body: { transformToString: async () => '{"ok":true}' } as never,
    });
    expect(await makeStore().getJson('content/settings.json')).toEqual({
      data: { ok: true },
      etag: '"abc"',
    });
    expect(s3.commandCalls(GetObjectCommand)[0]?.args[0].input).toMatchObject({
      Bucket: 'bucket',
      Key: 'content/settings.json',
      ResponseCacheControl: 'no-store',
    });
  });

  it('treats NoSuchKey, 404 and 403 AccessDenied as a missing file', async () => {
    for (const err of [
      s3Error('NoSuchKey', 404),
      s3Error('NotFound', 404),
      s3Error('AccessDenied', 403),
    ]) {
      s3.on(GetObjectCommand).rejects(err);
      expect(await makeStore().getJson('content/x.json')).toBeNull();
    }
  });

  it('writes JSON conditionally with the content cache headers', async () => {
    s3.on(PutObjectCommand).resolves({ ETag: '"new"' });
    expect(
      await makeStore().putJson('content/settings.json', { a: 1 }, { ifMatch: '"old"' }),
    ).toEqual({ etag: '"new"' });
    expect(s3.commandCalls(PutObjectCommand)[0]?.args[0].input).toMatchObject({
      IfMatch: '"old"',
      IfNoneMatch: undefined,
      ContentType: 'application/json; charset=utf-8',
      CacheControl: CACHE_CONTROL.contentJson,
    });
    await expect(makeStore().putJson('content/settings.json', {}, {})).rejects.toBeInstanceOf(
      ContentStoreError,
    );
  });

  it('maps write errors to ContentStoreError codes', async () => {
    const store = makeStore();
    const put = (
      err: Error,
      opts: { ifMatch?: string; ifNoneMatch?: '*' } = { ifMatch: '"e"' },
    ) => {
      s3.on(PutObjectCommand).rejects(err);
      return codeOf(store.putJson('content/settings.json', {}, opts));
    };
    expect(await put(s3Error('PreconditionFailed', 412))).toBe('precondition-failed');
    expect(await put(s3Error('PreconditionFailed', 412), { ifNoneMatch: '*' })).toBe(
      'already-exists',
    );
    expect(await put(s3Error('ConditionalRequestConflict', 409))).toBe('precondition-failed');
    expect(await put(s3Error('NoSuchKey', 404))).toBe('deleted-elsewhere');
    expect(await put(s3Error('AccessDenied', 403))).toBe('access-denied');
    expect(await put(new TypeError('Failed to fetch'))).toBe('network');
    expect(await put(s3Error('InternalError', 500))).toBe('unknown');
  });

  it('uploads media create-only with immutable caching, and deletes files', async () => {
    s3.on(PutObjectCommand).resolves({});
    s3.on(DeleteObjectCommand).resolves({});
    const store = makeStore();
    await store.putFile('media/designs/20261008-abcdefghij/480.webp', new Uint8Array([1, 2]), {
      contentType: 'image/webp',
      cacheControl: CACHE_CONTROL.immutable,
    });
    expect(s3.commandCalls(PutObjectCommand)[0]?.args[0].input).toMatchObject({
      IfNoneMatch: '*',
      ContentType: 'image/webp',
      CacheControl: CACHE_CONTROL.immutable,
    });
    s3.on(PutObjectCommand).rejects(s3Error('PreconditionFailed', 412));
    expect(
      await codeOf(
        store.putFile('k', new Uint8Array(), { contentType: 'image/webp', cacheControl: 'x' }),
      ),
    ).toBe('already-exists');
    await store.deleteFile('media/x/480.webp');
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(1);
    expect(store.publicUrl('media/x/480.webp')).toBe(
      'https://example.cloudfront.net/media/x/480.webp',
    );
  });
});
