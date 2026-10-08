import { describe, expect, it } from 'vitest';
import { contentBucketHost } from '../config/load-config.ts';
import {
  adminCsp,
  buildCsp,
  contentCsp,
  CSP_MAX_LENGTH,
  siteCsp,
} from '../lib/constructs/security-headers.ts';
import { testConfig } from './helpers.ts';

const SITE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "font-src 'self'; connect-src 'self'; frame-src https://www.google.com; object-src 'none'; base-uri 'self'; " +
  "form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests";

describe('buildCsp', () => {
  it('serializes directives, valueless ones bare', () => {
    expect(buildCsp({ 'default-src': ["'none'"], sandbox: [] })).toBe(
      "default-src 'none'; sandbox",
    );
  });

  it(`accepts exactly ${CSP_MAX_LENGTH} chars and throws above that`, () => {
    const name = 'img-src';
    const fill = (n: number) => buildCsp({ [name]: ['x'.repeat(n - name.length - 1)] });
    expect(fill(CSP_MAX_LENGTH)).toHaveLength(CSP_MAX_LENGTH);
    expect(() => fill(CSP_MAX_LENGTH + 1)).toThrow(/at most 1783/);
  });

  it('refuses unresolved CDK tokens', () => {
    expect(() => buildCsp({ 'connect-src': ['https://${Token[TOKEN.123]}'] })).toThrow(/tokens/);
  });
});

describe('policies', () => {
  const config = testConfig();

  it('site CSP is exactly the agreed policy', () => {
    expect(siteCsp()).toBe(SITE_CSP);
  });

  it('admin CSP allows only the AWS endpoints the admin calls', () => {
    const csp = adminCsp({ region: 'ap-south-1', contentBucketHost: contentBucketHost(config) });
    expect(csp).toContain(
      "connect-src 'self' https://cognito-idp.ap-south-1.amazonaws.com https://cognito-identity.ap-south-1.amazonaws.com " +
        'https://vichitra-prod-content-abc123.s3.ap-south-1.amazonaws.com https://cloudfront.amazonaws.com;',
    );
    expect(csp).toContain("img-src 'self' data: blob: https://*.cloudfront.net;");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp.length).toBeLessThanOrEqual(CSP_MAX_LENGTH);
  });

  it('admin CSP previews images from the apex once a domain is enabled', () => {
    const csp = adminCsp({
      region: 'ap-south-1',
      contentBucketHost: contentBucketHost(config),
      apex: 'example.com',
    });
    expect(csp).toContain(
      "img-src 'self' data: blob: https://*.cloudfront.net https://example.com;",
    );
  });

  it('content and media responses are sandboxed', () => {
    expect(contentCsp()).toBe("default-src 'none'; sandbox");
  });
});
