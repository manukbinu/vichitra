import { useMemo, type CSSProperties, type ReactNode } from 'react';
import type { ImageAsset } from '@vichitra/shared';
import { placeMasonry } from '@/lib/masonry.ts';
import styles from './Masonry.module.css';

/**
 * Masonry grid positioned from known image sizes. Cells are absolutely placed with
 * calc() in container-query units, so nothing moves when images load and DOM order
 * stays the design order. Browsers without container units get a plain grid.
 */
export function Masonry<T extends { image: ImageAsset }>({
  items,
  columns,
  itemKey,
  renderItem,
  label,
}: {
  items: readonly T[];
  columns: number;
  itemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  label: string;
}) {
  const layout = useMemo(
    () =>
      placeMasonry(
        items.map((i) => i.image),
        columns,
      ),
    [items, columns],
  );
  const height = `max(${layout.columns
    .map(
      (c) => `calc(${c.height.toFixed(4)} * var(--col) + ${Math.max(0, c.count - 1)} * var(--gap))`,
    )
    .join(', ')})`;

  return (
    <div className={styles.outer}>
      <ul
        aria-label={label}
        className={styles.grid}
        style={{ '--cols': columns, height } as CSSProperties}
      >
        {layout.cells.map((cell) => {
          const item = items[cell.index] as T;
          return (
            <li
              key={itemKey(item)}
              className={styles.cell}
              style={
                {
                  '--x': cell.column,
                  '--y': cell.top.toFixed(4),
                  '--n': cell.gapsAbove,
                  '--a': cell.aspect.toFixed(4),
                } as CSSProperties
              }
            >
              {renderItem(item)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
