import { describe, expect, it } from 'vitest';
import {
  assetKeys,
  collectAssetPaths,
  imageUrl,
  newAssetPath,
  pickWidth,
  srcSet,
  targetWidths,
} from '../src/index.ts';
import { createDemoContent } from '../src/seed/demo.ts';

const asset = {
  path: 'media/designs/20261008-abcdefghij',
  ext: 'webp' as const,
  widths: [480, 960, 1600],
};

describe('image helpers', () => {
  it('builds keys, urls and srcset', () => {
    expect(assetKeys(asset)).toEqual([
      'media/designs/20261008-abcdefghij/480.webp',
      'media/designs/20261008-abcdefghij/960.webp',
      'media/designs/20261008-abcdefghij/1600.webp',
    ]);
    expect(imageUrl(asset, 960)).toBe('/media/designs/20261008-abcdefghij/960.webp');
    expect(imageUrl(asset, 960, 'https://site.example')).toBe(
      'https://site.example/media/designs/20261008-abcdefghij/960.webp',
    );
    expect(srcSet(asset)).toContain('/media/designs/20261008-abcdefghij/1600.webp 1600w');
    expect(pickWidth(asset, 700)).toBe(960);
    expect(pickWidth(asset, 5000)).toBe(1600);
  });

  it('never upscales', () => {
    expect(targetWidths([480, 960, 1600], 4000)).toEqual([480, 960, 1600]);
    expect(targetWidths([480, 960, 1600], 1200)).toEqual([480, 960, 1200]);
    expect(targetWidths([480, 960, 1600], 300)).toEqual([300]);
    expect(targetWidths([1200], 1200)).toEqual([1200]);
  });

  it('creates IST-dated asset paths', () => {
    expect(newAssetPath('designs', 'abcdefghij', new Date('2026-10-07T20:00:00Z'))).toBe(
      'media/designs/20261008-abcdefghij',
    );
    expect(() => newAssetPath('designs', 'short')).toThrow();
  });

  it('collects every referenced media path', () => {
    const demo = createDemoContent();
    expect(collectAssetPaths(demo.settings, demo.gallery, demo.posts).size).toBe(21);
  });
});
