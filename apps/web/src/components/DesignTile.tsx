import { Link, type To } from 'react-router';
import type { Design } from '@vichitra/shared';
import { cx } from '@/lib/cx.ts';
import { Picture } from './Picture.tsx';
import styles from './DesignTile.module.css';

export const TILE_SIZES = '(min-width: 72rem) 25vw, (min-width: 48rem) 33vw, 50vw';

/**
 * A design in the grid or the featured rail. It is a real link to the shareable
 * "?d=CODE" URL, so open-in-new-tab and copy-link work; the page opens the lightbox.
 */
export function DesignTile({
  design,
  to,
  sizes = TILE_SIZES,
  className,
  inPage = true,
}: {
  design: Design;
  to: To;
  sizes?: string;
  className?: string;
  /** True when the lightbox opens on this same page (Back/close then returns here). */
  inPage?: boolean;
}) {
  return (
    <Link
      to={to}
      preventScrollReset={inPage}
      state={inPage ? { lightbox: true } : undefined}
      className={cx(styles.tile, className)}
      data-code={design.code}
    >
      <Picture asset={design.image} alt="" sizes={sizes} className={styles.img} />
      <span className={styles.meta}>
        <span className={styles.code}>{design.code}</span>
        <span className={styles.title}>{design.title}</span>
      </span>
    </Link>
  );
}
