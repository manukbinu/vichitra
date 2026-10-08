import type { z } from 'zod';
import { pickWidth, variantKey, type ImageAsset } from '@vichitra/shared';
import { useServices } from '@/data/services';
import { cn } from '@/lib/utils';

/** An image asset as stored or as held by a form (defaults not yet applied). */
export type ImageAssetLike = z.input<typeof ImageAsset>;

/**
 * Preview of an uploaded image from the public site's /media path. Uses the stored
 * width/height and dominant colour so the layout doesn't jump while it loads.
 */
export function AssetImage({
  asset,
  alt,
  sizes = '(min-width: 768px) 240px, 50vw',
  displayWidth = 480,
  className,
  fit = 'cover',
}: {
  asset: ImageAssetLike;
  alt: string;
  sizes?: string;
  displayWidth?: number;
  className?: string;
  fit?: 'cover' | 'contain';
}) {
  const { store } = useServices();
  const url = (w: number) => store.publicUrl(variantKey(asset, w));
  return (
    <img
      src={url(pickWidth(asset, displayWidth))}
      srcSet={asset.widths.map((w) => `${url(w)} ${w}w`).join(', ')}
      sizes={sizes}
      width={asset.width}
      height={asset.height}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(
        'h-full w-full',
        fit === 'cover' ? 'object-cover' : 'object-contain',
        className,
      )}
      style={{ backgroundColor: asset.hasAlpha ? undefined : asset.dominant }}
    />
  );
}
