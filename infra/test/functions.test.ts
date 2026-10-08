import { describe, expect, it } from 'vitest';
import { SHELL_ROUTES } from '@vichitra/shared';
import { functionCode, type FunctionName } from '../lib/functions.ts';

/**
 * CloudFront Functions are plain ES5-style JS files. Load the exact text that gets
 * deployed (placeholders substituted) and run its handler against sample events.
 */
type QueryValue = { value: string; multiValue?: { value: string }[] };
interface CfRequest {
  method: string;
  uri: string;
  querystring: Record<string, QueryValue>;
  headers: Record<string, { value: string }>;
}
interface CfResponse {
  statusCode: number;
  statusDescription?: string;
  headers: Record<string, { value: string }>;
}
type Handler = (event: { request: CfRequest }) => CfRequest | CfResponse;

function loadHandler(name: FunctionName, replacements?: Record<string, string>): Handler {
  const code = functionCode(name, replacements);
  return new Function(`${code}\nreturn handler;`)() as Handler;
}

function event(
  uri: string,
  host = 'd111111abcdef8.cloudfront.net',
  querystring: Record<string, QueryValue> = {},
) {
  return { request: { method: 'GET', uri, querystring, headers: { host: { value: host } } } };
}

const isResponse = (r: CfRequest | CfResponse): r is CfResponse => 'statusCode' in r;

function uriOf(result: CfRequest | CfResponse): string {
  if (isResponse(result)) throw new Error(`Expected a request, got ${result.statusCode}`);
  return result.uri;
}

describe('site-viewer-request (no domain yet)', () => {
  const handler = loadHandler('site-viewer-request', { __CANONICAL_HOST__: '' });

  it('rewrites every shell route, with or without a trailing slash', () => {
    for (const route of SHELL_ROUTES) {
      expect(uriOf(handler(event(`/${route}`)))).toBe(`/${route}/index.html`);
      expect(uriOf(handler(event(`/${route}/`)))).toBe(`/${route}/index.html`);
    }
  });

  it('only matches exact routes', () => {
    for (const uri of [
      '/',
      '/agnix',
      '/agni/extra',
      '/AGNI',
      '/assets/agni.js',
      '/agni/index.html',
      '/404.html',
    ])
      expect(uriOf(handler(event(uri)))).toBe(uri);
  });

  it('does not redirect *.cloudfront.net while no domain is enabled', () => {
    const result = handler(
      event('/kaal', 'd111111abcdef8.cloudfront.net', { d: { value: 'KL-001' } }),
    );
    expect(uriOf(result)).toBe('/kaal/index.html');
    expect((result as CfRequest).querystring).toEqual({ d: { value: 'KL-001' } });
  });

  it('keeps the query string untouched when rewriting', () => {
    const qs = { d: { value: 'AG-012' }, tag: { value: 'bold' } };
    const result = handler(event('/agni/', 'd111111abcdef8.cloudfront.net', qs)) as CfRequest;
    expect(result.uri).toBe('/agni/index.html');
    expect(result.querystring).toBe(qs);
  });
});

describe('site-viewer-request (domain enabled)', () => {
  const handler = loadHandler('site-viewer-request', { __CANONICAL_HOST__: 'example.com' });

  function redirect(uri: string, host: string, qs: Record<string, QueryValue> = {}): CfResponse {
    const result = handler(event(uri, host, qs));
    if (!isResponse(result)) throw new Error('Expected a redirect');
    return result;
  }

  it('301s www to the apex, keeping path and query', () => {
    const r = redirect('/agni', 'www.example.com', { d: { value: 'AG-001' } });
    expect(r.statusCode).toBe(301);
    expect(r.headers.location?.value).toBe('https://example.com/agni?d=AG-001');
  });

  it('301s the cloudfront.net host to the apex', () => {
    const r = redirect('/', 'd111111abcdef8.cloudfront.net');
    expect(r.statusCode).toBe(301);
    expect(r.headers.location?.value).toBe('https://example.com/');
  });

  it('serializes multi-value, empty and still-encoded query parameters', () => {
    const r = redirect('/events', 'WWW.EXAMPLE.COM', {
      tag: { value: 'a', multiValue: [{ value: 'a' }, { value: 'b%20c' }] },
      flag: { value: '' },
      q: { value: 'x%26y' },
    });
    expect(r.headers.location?.value).toBe(
      'https://example.com/events?tag=a&tag=b%20c&flag&q=x%26y',
    );
  });

  it('serves the apex normally and leaves unknown hosts alone', () => {
    expect(uriOf(handler(event('/contact', 'example.com')))).toBe('/contact/index.html');
    expect(uriOf(handler(event('/contact', 'other.example.org')))).toBe('/contact/index.html');
  });
});

describe('admin-viewer-request', () => {
  const handler = loadHandler('admin-viewer-request');

  it('sends extensionless paths to the SPA shell', () => {
    for (const uri of ['/', '/gallery', '/gallery/kaal', '/posts/p_abc123/edit', '/settings/'])
      expect(uriOf(handler(event(uri, 'admin.example.com')))).toBe('/index.html');
  });

  it('passes real files through', () => {
    for (const uri of [
      '/config.json',
      '/assets/index-abc123.js',
      '/manifest.webmanifest',
      '/icons/icon-192.png',
    ])
      expect(uriOf(handler(event(uri, 'admin.example.com')))).toBe(uri);
  });
});

describe('functionCode', () => {
  it('substitutes placeholders and refuses unsafe values', () => {
    expect(functionCode('site-viewer-request', { __CANONICAL_HOST__: 'example.com' })).toContain(
      "var CANONICAL_HOST = 'example.com';",
    );
    expect(() =>
      functionCode('site-viewer-request', { __CANONICAL_HOST__: "x'; alert(1); '" }),
    ).toThrow(/Refusing/);
    expect(() =>
      functionCode('admin-viewer-request', { __CANONICAL_HOST__: 'example.com' }),
    ).toThrow(/no __CANONICAL/);
  });

  it('stays well under the 10 KB CloudFront Function limit', () => {
    expect(
      Buffer.byteLength(functionCode('site-viewer-request', { __CANONICAL_HOST__: 'example.com' })),
    ).toBeLessThan(10_240);
    expect(Buffer.byteLength(functionCode('admin-viewer-request'))).toBeLessThan(10_240);
  });
});
