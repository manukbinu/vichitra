import type { CSSProperties } from 'react';
import { imageUrl, pickWidth, srcSet, type ImageAsset } from '@vichitra/shared';
import { cx } from '@/lib/cx.ts';
import styles from './Picture.module.css';

export interface PictureProps {
  asset: ImageAsset;
  alt: string;
  /** Rendered width hint for srcset selection, e.g. "(min-width: 48rem) 33vw, 50vw". */
  sizes: string;
  /** Hero/LCP image: eager + fetchpriority=high. Everything else is lazy. */
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Responsive image from an uploaded ImageAsset: srcset from the stored widths, intrinsic
 * width/height always set (no layout shift) and the dominant colour as a placeholder.
 */
export function Picture({ asset, alt, sizes, priority = false, className, style }: PictureProps) {
  return (
    <img
      className={cx(styles.img, className)}
      src={imageUrl(asset, pickWidth(asset, 960))}
      srcSet={srcSet(asset)}
      sizes={sizes}
      width={asset.width}
      height={asset.height}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      style={asset.hasAlpha ? style : { backgroundColor: asset.dominant, ...style }}
    />
  );
}
