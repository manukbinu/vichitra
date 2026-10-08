import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IMAGE_LIMITS, PERMANENCE_WARNING } from '@vichitra/shared';
import { PermanenceHint } from '@/components/form/PermanenceHint';
import {
  averageColor,
  coverCrop,
  fitWithin,
  hasTransparency,
  imageFileProblem,
  planVariants,
  sourceWarnings,
  stepDownWidths,
  toHex,
} from '@/image/math';
import { convertForAllDay, fromFormDate, toFormDate } from '@/screens/posts/postForm';

describe('image math', () => {
  it('computes the dominant (alpha-weighted average) colour', () => {
    expect(averageColor([255, 0, 0, 255, 0, 0, 255, 255])).toBe('#800080');
    expect(averageColor([255, 255, 255, 0, 10, 20, 30, 255])).toBe('#0A141E');
    expect(averageColor([1, 2, 3, 0])).toBe('#1A1410');
    expect(toHex(300, -5, 15.6)).toBe('#FF0010');
  });

  it('detects transparency', () => {
    expect(hasTransparency([0, 0, 0, 255, 0, 0, 0, 255])).toBe(false);
    expect(hasTransparency([0, 0, 0, 255, 0, 0, 0, 100])).toBe(true);
  });

  it('caps the decode size and never upscales', () => {
    expect(fitWithin(8000, 6000, 4096)).toEqual({ width: 4096, height: 3072 });
    expect(fitWithin(3000, 6000, 4096)).toEqual({ width: 2048, height: 4096 });
    expect(fitWithin(1000, 800, 4096)).toEqual({ width: 1000, height: 800 });
  });

  it('steps down by halves before the final width', () => {
    expect(stepDownWidths(4000, 480)).toEqual([2000, 1000, 500, 480]);
    expect(stepDownWidths(900, 480)).toEqual([480]);
  });

  it('plans variants per preset without upscaling', () => {
    expect(planVariants('design', 2000, 2500)).toEqual([
      { width: 480, height: 600 },
      { width: 960, height: 1200 },
      { width: 1600, height: 2000 },
    ]);
    expect(planVariants('design', 1000, 1000).map((v) => v.width)).toEqual([480, 960, 1000]);
    expect(planVariants('og', 3000, 3000)).toEqual([{ width: 1200, height: 630 }]);
    expect(coverCrop(2000, 1000, 1, 1)).toEqual({ sx: 500, sy: 0, sw: 1000, sh: 1000 });
  });

  it('rejects HEIC / SVG / oversized files with clear messages and warns about small images', () => {
    expect(imageFileProblem({ name: 'IMG_1.HEIC', type: '', size: 10 })).toMatch(/export as JPEG/);
    expect(imageFileProblem({ name: 'a.svg', type: 'image/svg+xml', size: 10 })).toMatch(/SVG/);
    expect(
      imageFileProblem({ name: 'a.jpg', type: 'image/jpeg', size: IMAGE_LIMITS.maxInputBytes + 1 }),
    ).toMatch(/too large/);
    expect(imageFileProblem({ name: 'a.jpg', type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(sourceWarnings('design', 600)).toHaveLength(1);
    expect(sourceWarnings('design', 1600)).toHaveLength(0);
  });
});

describe('post editor IST conversions', () => {
  it('shows stored times in India time regardless of the machine time zone', () => {
    expect(toFormDate('2026-10-18T11:30:00Z', false)).toBe('2026-10-18T17:00');
    expect(toFormDate('2026-10-18T20:00:00Z', true)).toBe('2026-10-19');
    expect(toFormDate(null, false)).toBe('');
  });

  it('stores input values as +05:30 ISO strings', () => {
    expect(fromFormDate('2026-10-18T17:00')).toBe('2026-10-18T17:00:00+05:30');
    expect(fromFormDate('2026-10-18')).toBe('2026-10-18T00:00:00+05:30');
    expect(fromFormDate('  ')).toBeNull();
    expect(fromFormDate('nonsense')).toBeNull();
    expect(toFormDate(fromFormDate('2026-12-31T23:45'), false)).toBe('2026-12-31T23:45');
  });

  it('converts between date and date-time when "All day" is switched', () => {
    expect(convertForAllDay('2026-10-18T17:00', true)).toBe('2026-10-18');
    expect(convertForAllDay('2026-10-18', false)).toBe('2026-10-18T00:00');
    expect(convertForAllDay('', false)).toBe('');
  });
});

describe('PermanenceHint', () => {
  it('warns about wording that implies permanence', () => {
    render(<PermanenceHint value="Ink that lasts forever" />);
    expect(screen.getByRole('status')).toHaveTextContent(PERMANENCE_WARNING);
    expect(screen.getByRole('status')).toHaveTextContent('forever');
  });

  it('stays quiet for temporary / negated wording', () => {
    const { container } = render(<PermanenceHint value="Nothing permanent — lasts 5 to 7 days" />);
    expect(container).toBeEmptyDOMElement();
  });
});
