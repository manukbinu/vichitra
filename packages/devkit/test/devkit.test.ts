import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DOC_KEYS, parseDoc } from '@vichitra/shared';
import { runContentStoreContract } from '@vichitra/shared/testing';
import { LocalFileStore, placeholderPng, resetLocalContent, resolveKey } from '../src/index.ts';

const dirs: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), 'vichitra-'));
  dirs.push(d);
  return d;
};
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

runContentStoreContract('local file store', () => new LocalFileStore(tempDir()));

describe('resolveKey', () => {
  const root = tempDir();
  it.each([
    'content/../secret.json',
    '../etc/passwd',
    'content\\settings.json',
    '/content/settings.json',
    'src/index.ts',
    'media/../../x.png',
    'content/Settings.JSON',
  ])('rejects %s', (key) => {
    expect(() => resolveKey(root, key)).toThrow();
  });
  it('accepts content and media keys', () => {
    expect(resolveKey(root, 'content/settings.json')).toContain('settings.json');
    expect(resolveKey(root, 'media/designs/20261008-abcdefghij/960.webp')).toContain('960.webp');
  });
});

describe('placeholder images', () => {
  it('encodes a valid PNG', () => {
    const png = placeholderPng('kaal', 40, 50, 1);
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });
});

describe('resetLocalContent', () => {
  it('writes the prod seed', () => {
    const dir = tempDir();
    resetLocalContent({ dir });
    const settings = JSON.parse(readFileSync(join(dir, ...DOC_KEYS.settings.split('/')), 'utf8'));
    expect(parseDoc('settings', settings).brand.name).toBe('Vichitra Ink');
    expect(() => readdirSync(join(dir, 'media'))).toThrow();
  });

  it('writes demo docs and placeholder images', () => {
    const dir = tempDir();
    const docs = resetLocalContent({ dir, demo: true, now: new Date('2026-11-15T12:00:00+05:30') });
    expect(docs.gallery.designs).toHaveLength(18);
    const first = docs.gallery.designs[0]!.image;
    const png = readFileSync(join(dir, ...`${first.path}/480.png`.split('/')));
    expect(png.length).toBeGreaterThan(100);
  }, 60_000);
});
