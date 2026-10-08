import { z } from 'zod';
import { HexColor } from './primitives.ts';

export const ImageExt = z.enum(['webp', 'jpg', 'png']);
export type ImageExt = z.infer<typeof ImageExt>;

/** media/{kind}/{yyyymmdd}-{nanoid10} — one directory per uploaded image. */
export const AssetPath = z
  .string()
  .regex(/^media\/(designs|posts|brand|site)\/\d{8}-[A-Za-z0-9_-]{10}$/, 'Invalid media path');

/**
 * An uploaded image: the browser produced one file per width at
 * `${path}/${w}.${ext}`. Widths are actual pixel widths, ascending, never upscaled.
 * Raster only — SVG uploads are not allowed.
 */
export const ImageAsset = z
  .object({
    path: AssetPath,
    ext: ImageExt,
    widths: z.array(z.int().positive().max(4096)).min(1).max(8),
    /** Pixel size of the largest variant. */
    width: z.int().positive().max(4096),
    height: z.int().positive().max(8192),
    /** Average colour, used as a placeholder while loading. */
    dominant: HexColor.default('#1A1410'),
    hasAlpha: z.boolean().default(false),
  })
  .refine((a) => a.widths.every((w, i) => i === 0 || w > (a.widths[i - 1] ?? 0)), {
    message: 'widths must be ascending',
    path: ['widths'],
  });

export type ImageAsset = z.infer<typeof ImageAsset>;
