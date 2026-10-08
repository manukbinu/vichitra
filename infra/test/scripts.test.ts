import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CACHE_CONTROL, assetKeys, parseDoc } from '@vichitra/shared';
import { createDemoContent } from '@vichitra/shared/demo-seed';
import { SEED_SETTINGS, seedDocs } from '@vichitra/shared/seed';
// Pure helpers of the deploy scripts (scripts/ has no vitest project of its own).
import {
  collectAssets,
  findCopyProblems,
  referencedMediaKeys,
} from '../../scripts/lib/content-check.ts';
import { toPosixKey } from '../../scripts/lib/paths.ts';
import { planUpload, pruneCandidates, readDirFiles } from '../../scripts/lib/upload-plan.ts';
import { md5Etag } from '../../scripts/lib/util.ts';

const tmp = mkdtempSync(join(tmpdir(), 'vichitra-scripts-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('upload planning', () => {
  it('turns Windows paths into POSIX keys', () => {
    expect(toPosixKey('assets\\index-abc.js')).toBe('assets/index-abc.js');
    expect(toPosixKey('agni/index.html')).toBe('agni/index.html');
  });

  it('walks a build folder into POSIX keys', () => {
    const dist = join(tmp, 'dist');
    mkdirSync(join(dist, 'assets'), { recursive: true });
    mkdirSync(join(dist, 'agni'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), '<!doctype html>');
    writeFileSync(join(dist, 'assets', 'app-1a2b.js'), 'console.log(1)');
    writeFileSync(join(dist, 'agni', 'index.html'), '<!doctype html>');
    expect([...readDirFiles(dist).keys()].sort()).toEqual([
      'agni/index.html',
      'assets/app-1a2b.js',
      'index.html',
    ]);
  });

  it('orders assets → other files → config.json → shells → index.html last', () => {
    const files = new Map<string, string>([
      ['index.html', 'i'],
      ['404.html', 'n'],
      ['kaal/index.html', 'k'],
      ['config.json', '{}'],
      ['robots.txt', 'r'],
      ['boot.js', 'b'],
      ['assets/index-x1.js', 'a'],
      ['assets/index-x1.css', 'c'],
      ['content/settings.json', 'never from a build'],
      ['media/site/x/1.png', 'never from a build'],
    ]);
    const plan = planUpload(files);
    expect(plan.map((f) => f.key)).toEqual([
      'assets/index-x1.css',
      'assets/index-x1.js',
      'boot.js',
      'robots.txt',
      'config.json',
      '404.html',
      'kaal/index.html',
      'index.html',
    ]);
    const byKey = Object.fromEntries(plan.map((f) => [f.key, f]));
    expect(byKey['assets/index-x1.js']?.cacheControl).toBe(CACHE_CONTROL.immutable);
    expect(byKey['index.html']?.cacheControl).toBe(CACHE_CONTROL.html);
    expect(byKey['kaal/index.html']?.cacheControl).toBe(CACHE_CONTROL.html);
    expect(byKey['config.json']?.cacheControl).toBe(CACHE_CONTROL.html);
    expect(byKey['robots.txt']?.cacheControl).toBe(CACHE_CONTROL.html);
    expect(byKey['boot.js']?.cacheControl).toBe(CACHE_CONTROL.unhashed);
    expect(byKey['index.html']?.contentType).toBe('text/html; charset=utf-8');
    expect(byKey['assets/index-x1.js']?.contentType).toBe('text/javascript; charset=utf-8');
    expect(byKey['config.json']?.contentType).toBe('application/json; charset=utf-8');
    expect(byKey['index.html']?.etag).toBe(md5Etag('i'));
    expect(byKey['index.html']?.etag).toBe('"865c0c0b4ab0e063e5caa3387c1a8741"');
  });

  it('prunes only old assets that are no longer built', () => {
    const now = new Date('2026-10-08T00:00:00Z');
    const old = new Date('2026-08-01T00:00:00Z');
    const recent = new Date('2026-10-01T00:00:00Z');
    const existing = [
      { key: 'assets/old-1.js', lastModified: old },
      { key: 'assets/recent-1.js', lastModified: recent },
      { key: 'assets/current.js', lastModified: old },
      { key: 'agni/index.html', lastModified: old },
    ];
    expect(pruneCandidates(existing, new Set(['assets/current.js']), now)).toEqual([
      'assets/old-1.js',
    ]);
  });
});

describe('content checks', () => {
  it('finds every referenced image variant', () => {
    const demo = createDemoContent(new Date('2026-11-15T12:00:00+05:30'));
    const expected = [...new Set(demo.assets.flatMap(({ asset }) => assetKeys(asset)))].sort();
    expect(referencedMediaKeys(demo.settings, demo.gallery, demo.posts)).toEqual(expected);
    expect(collectAssets(seedDocs().settings, seedDocs().gallery, seedDocs().posts)).toEqual([]);
  });

  it('passes the production seed (permanence FAQ and disclaimer are allowlisted)', () => {
    const docs = seedDocs();
    expect(findCopyProblems('settings', docs.settings)).toEqual([]);
    expect(findCopyProblems('gallery', docs.gallery)).toEqual([]);
    expect(findCopyProblems('posts', docs.posts)).toEqual([]);
  });

  it('flags permanence wording and literal placeholders anywhere else', () => {
    const settings = parseDoc('settings', {
      ...SEED_SETTINGS,
      home: {
        ...SEED_SETTINGS.home,
        manifesto: { heading: 'Ink that stays forever', body: 'Lasts X–Y days.' },
      },
      socials: {
        ...SEED_SETTINGS.socials,
        // Links are not copy: a URL containing "forever" is fine.
        instagram: { handle: 'thenameisyash', url: 'https://www.instagram.com/forever/' },
      },
    });
    const problems = findCopyProblems('settings', settings);
    expect(problems.map((p) => `${p.kind} ${p.path}`).sort()).toEqual([
      'permanence home.manifesto.heading',
      'placeholder home.manifesto.body',
    ]);
  });
});
