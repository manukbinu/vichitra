import { describe, expect, it } from 'vitest';
import {
  applicationTimeText,
  fillCopy,
  findPermanenceWording,
  longevityText,
} from '../src/index.ts';
import { SEED_POSTS, SEED_SETTINGS } from '../src/seed/index.ts';
import { createDemoContent } from '../src/seed/demo.ts';

/** Collect every string in a JSON value with its path. */
function strings(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}

// Only the "Are your tattoos permanent?" FAQ may use the word without a negation.
const ALLOWED = [/^faq\[0\]\.(q|a)$/];

describe('temporary-only copy guard', () => {
  it('flags permanence wording', () => {
    expect(findPermanenceWording('Ink that lasts forever')).toHaveLength(1);
    expect(findPermanenceWording('A permanent tattoo')).toHaveLength(1);
    expect(findPermanenceWording('This design never fades')).toHaveLength(1);
  });

  it('allows negated phrases', () => {
    expect(findPermanenceWording('We do not offer permanent tattoos.')).toHaveLength(0);
    expect(findPermanenceWording('Nothing permanent, ever.')).toHaveLength(0);
    expect(findPermanenceWording('Never permanent.')).toHaveLength(0);
    expect(findPermanenceWording('A non-permanent look')).toHaveLength(0);
  });

  it('seed and demo copy contain no permanence wording', () => {
    const demo = createDemoContent();
    const all = [
      ...strings(SEED_SETTINGS),
      ...strings(SEED_POSTS).map(([p, s]) => [`posts.${p}`, s] as [string, string]),
      ...strings(demo.gallery).map(([p, s]) => [`gallery.${p}`, s] as [string, string]),
      ...strings(demo.posts).map(([p, s]) => [`posts.${p}`, s] as [string, string]),
    ];
    const bad = all.filter(
      ([p, s]) => !ALLOWED.some((r) => r.test(p)) && findPermanenceWording(s).length > 0,
    );
    expect(bad).toEqual([]);
  });

  it('never shows a literal X–Y placeholder', () => {
    const all = strings(SEED_SETTINGS).map(([, s]) => s);
    expect(all.filter((s) => /X\s*[–-]\s*Y/.test(s))).toEqual([]);
  });
});

describe('facts copy', () => {
  it('uses numbers only when both are set', () => {
    expect(longevityText({ minDays: null, maxDays: 7, fallback: 'Several days' })).toBe(
      'Several days',
    );
    expect(longevityText({ minDays: 5, maxDays: 7, fallback: 'x' })).toBe('Lasts 5–7 days');
    expect(longevityText({ minDays: 7, maxDays: 7, fallback: 'x' })).toBe('Lasts about 7 days');
    expect(applicationTimeText({ minMinutes: 20, maxMinutes: 30, fallback: 'x' })).toBe(
      'Takes 20–30 minutes',
    );
  });

  it('fills copy tokens', () => {
    expect(
      fillCopy('About {brand}. {longevity}', {
        brand: 'Vichitra Ink',
        longevity: 'Lasts 5–7 days',
      }),
    ).toBe('About Vichitra Ink. Lasts 5–7 days');
  });
});
