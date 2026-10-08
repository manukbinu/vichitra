import { describe, expect, it } from 'vitest';
import { columnsForWidth, placeMasonry } from '@/lib/masonry.ts';

describe('placeMasonry', () => {
  it('places each item in the currently shortest column (ties → left-most)', () => {
    const sizes = [
      { width: 100, height: 200 }, // tall
      { width: 100, height: 100 },
      { width: 100, height: 100 },
      { width: 100, height: 50 },
    ];
    const { cells, columns } = placeMasonry(sizes, 2, 0);
    expect(cells.map((c) => c.column)).toEqual([0, 1, 1, 0]);
    expect(cells[2]).toMatchObject({ top: 1, gapsAbove: 1, aspect: 1 });
    expect(cells[3]).toMatchObject({ top: 2, gapsAbove: 1, aspect: 0.5 });
    expect(columns).toEqual([
      { height: 2.5, count: 2 },
      { height: 2, count: 2 },
    ]);
  });

  it('keeps DOM order = input order and positions from known sizes only', () => {
    const sizes = Array.from({ length: 9 }, (_, i) => ({
      width: 300,
      height: 300 + (i % 3) * 120,
    }));
    const { cells } = placeMasonry(sizes, 3);
    expect(cells.map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(cells.slice(0, 3).map((c) => c.column)).toEqual([0, 1, 2]);
    // The 4th item goes under the shortest of the first row (item 0).
    expect(cells[3]?.column).toBe(0);
  });

  it('counts gaps when comparing columns', () => {
    // Column 0 has two short items (+1 gap), column 1 one slightly taller item.
    const sizes = [
      { width: 100, height: 100 },
      { width: 100, height: 195 },
      { width: 100, height: 100 },
      { width: 100, height: 100 },
    ];
    expect(placeMasonry(sizes, 2, 0.1).cells[3]?.column).toBe(1);
  });

  it('handles 2/3/4 columns by viewport width', () => {
    expect(columnsForWidth(375)).toBe(2);
    expect(columnsForWidth(800)).toBe(3);
    expect(columnsForWidth(1440)).toBe(4);
    expect(placeMasonry([{ width: 0, height: 10 }], 0).cells[0]).toMatchObject({
      column: 0,
      aspect: 1,
    });
  });
});
