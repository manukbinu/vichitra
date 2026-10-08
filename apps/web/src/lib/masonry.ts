/**
 * Masonry placement from KNOWN image sizes (width/height come with every ImageAsset), so
 * tiles are positioned before any image loads: zero layout shift, DOM order = design
 * order (keyboard and screen-reader order stay natural).
 *
 * Units: positions are measured in column widths (an item's height = h / w), plus a
 * count of gaps, so CSS can turn them into lengths with calc() at any viewport width.
 */
export interface MasonryCell {
  index: number;
  column: number;
  /** Sum of the aspect ratios (h/w) of the items above, in column widths. */
  top: number;
  /** Number of gaps above this item. */
  gapsAbove: number;
  /** This item's own height in column widths. */
  aspect: number;
}

export interface MasonryColumn {
  /** Total height in column widths (excluding gaps). */
  height: number;
  /** Number of items in the column. */
  count: number;
}

export interface MasonryLayout {
  cells: MasonryCell[];
  columns: MasonryColumn[];
}

/**
 * Shortest-column-first placement. `gapRatio` (gap ÷ column width) breaks near-ties the
 * way the eye sees them; ties go to the left-most column.
 */
export function placeMasonry(
  sizes: ReadonlyArray<{ width: number; height: number }>,
  columnCount: number,
  gapRatio = 0.05,
): MasonryLayout {
  const n = Math.max(1, Math.floor(columnCount));
  const columns: MasonryColumn[] = Array.from({ length: n }, () => ({ height: 0, count: 0 }));
  const extent = (c: MasonryColumn) => c.height + c.count * gapRatio;
  const cells = sizes.map((size, index) => {
    let best = 0;
    for (let c = 1; c < n; c++) {
      if (extent(columns[c] as MasonryColumn) < extent(columns[best] as MasonryColumn) - 1e-9)
        best = c;
    }
    const col = columns[best] as MasonryColumn;
    const aspect = size.width > 0 ? size.height / size.width : 1;
    const cell: MasonryCell = {
      index,
      column: best,
      top: col.height,
      gapsAbove: col.count,
      aspect,
    };
    col.height += aspect;
    col.count += 1;
    return cell;
  });
  return { cells, columns };
}

/** Column count for a viewport width in CSS px: 2 on phones, 3 on tablets, 4 on desktop. */
export function columnsForWidth(width: number): 2 | 3 | 4 {
  if (width >= 1152) return 4;
  if (width >= 768) return 3;
  return 2;
}
