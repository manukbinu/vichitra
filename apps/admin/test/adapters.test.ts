import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminConfigError, createAdapters } from '@/adapters';
import { S3ContentStore } from '@/adapters/store/s3';
import { TEST_CONFIG } from './helpers';

afterEach(() => vi.unstubAllEnvs());

describe('createAdapters', () => {
  it('uses the local stand-ins only in a dev build with mode "local"', async () => {
    const adapters = await createAdapters(TEST_CONFIG);
    expect(adapters.auth.mode).toBe('local');
    expect(adapters.dev?.banner).toMatch(/LOCAL MODE/);
  });

  it('refuses local mode in a production build', async () => {
    vi.stubEnv('DEV', false);
    await expect(createAdapters(TEST_CONFIG)).rejects.toBeInstanceOf(AdminConfigError);
  });

  it('uses Cognito + S3 in aws mode', async () => {
    const adapters = await createAdapters({
      ...TEST_CONFIG,
      mode: 'aws',
      region: 'ap-south-1',
      userPoolId: 'ap-south-1_abc',
      userPoolClientId: 'client',
      identityPoolId: 'ap-south-1:00000000-0000-0000-0000-000000000000',
      contentBucket: 'bucket',
      siteDistributionId: 'E123',
      siteUrl: 'https://example.cloudfront.net',
    });
    expect(adapters.auth.mode).toBe('aws');
    expect(adapters.store).toBeInstanceOf(S3ContentStore);
    expect(adapters.dev).toBeUndefined();
  }, 60_000); // first import of Amplify + the S3 SDK is slow
});

/** Run after `npm run build -w @vichitra/admin`; skipped when there is no build output. */
// jsdom gives import.meta.url an http: scheme, so resolve from the working directory
// (repo root via the root vitest config, or apps/admin when run from there).
const dist = resolve(existsSync('apps/admin') ? 'apps/admin/dist' : 'dist');

function jsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsFiles(path);
    return name.endsWith('.js') ? [path] : [];
  });
}

describe.skipIf(!existsSync(dist))('production build', () => {
  it('contains no local-mode code', () => {
    const files = jsFiles(dist);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const code = readFileSync(file, 'utf8');
      expect(code, file).not.toContain('LOCAL MODE');
      expect(code, file).not.toContain('__local');
    }
  });
});
