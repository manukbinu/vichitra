import type { MediaKind } from '../paths.ts';
import type { ImageAsset } from '../schema/image.ts';
import type { GalleryDoc } from '../schema/gallery.ts';
import type { PostsDoc } from '../schema/posts.ts';
import type { SettingsDoc } from '../schema/settings.ts';
import { istDateStamp } from '../time/ist.ts';

/** Resize presets used by the admin's in-browser image pipeline. */
export const IMAGE_PRESETS = {
  design: { kind: 'designs', widths: [480, 960, 1600], quality: 0.82, keepAlpha: false },
  post: { kind: 'posts', widths: [480, 960, 1600], quality: 0.82, keepAlpha: false },
  cover: { kind: 'site', widths: [480, 960, 1600], quality: 0.82, keepAlpha: false },
  logo: { kind: 'brand', widths: [128, 256, 512], quality: 0.9, keepAlpha: true },
  og: { kind: 'site', widths: [1200], quality: 0.85, keepAlpha: false, crop: { w: 1200, h: 630 } },
} as const satisfies Record<
  string,
  {
    kind: MediaKind;
    widths: readonly number[];
    quality: number;
    keepAlpha: boolean;
    crop?: { w: number; h: number };
  }
>;
export type ImagePreset = keyof typeof IMAGE_PRESETS;

/** Upload limits shown to the owner. */
export const IMAGE_LIMITS = {
  maxInputBytes: 25 * 1024 * 1024,
  maxDecodeEdge: 4096,
  warnBelowWidth: 800,
  maxFilesPerBatch: 20,
  acceptedTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
} as const;

/** media/{kind}/{yyyymmdd}-{id10}; `id` must be 10 url-safe chars (nanoid(10)). */
export function newAssetPath(kind: MediaKind, id: string, date: Date = new Date()): string {
  if (!/^[A-Za-z0-9_-]{10}$/.test(id)) throw new Error('asset id must be 10 url-safe characters');
  return `media/${kind}/${istDateStamp(date)}-${id}`;
}

export const CONTENT_TYPES = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' } as const;

/** S3 key / URL path (no leading slash) of one variant. */
export function variantKey(asset: Pick<ImageAsset, 'path' | 'ext'>, width: number): string {
  return `${asset.path}/${width}.${asset.ext}`;
}

export function assetKeys(asset: Pick<ImageAsset, 'path' | 'ext' | 'widths'>): string[] {
  return asset.widths.map((w) => variantKey(asset, w));
}

/** Public URL of a variant. `base` is '/' on the site or the site origin in the admin. */
export function imageUrl(
  asset: Pick<ImageAsset, 'path' | 'ext'>,
  width: number,
  base = '/',
): string {
  return `${base.endsWith('/') ? base : `${base}/`}${variantKey(asset, width)}`;
}

export function srcSet(asset: Pick<ImageAsset, 'path' | 'ext' | 'widths'>, base = '/'): string {
  return asset.widths.map((w) => `${imageUrl(asset, w, base)} ${w}w`).join(', ');
}

/** Smallest variant at least `target` px wide (or the largest available). */
export function pickWidth(asset: Pick<ImageAsset, 'widths'>, target: number): number {
  return asset.widths.find((w) => w >= target) ?? asset.widths[asset.widths.length - 1] ?? target;
}

export function largestUrl(asset: Pick<ImageAsset, 'path' | 'ext' | 'widths'>, base = '/'): string {
  return imageUrl(asset, asset.widths[asset.widths.length - 1] ?? asset.widths[0] ?? 0, base);
}

/**
 * Widths to generate for a source image: the preset widths that fit, plus the
 * source width itself when it is smaller than the largest preset (never upscale).
 */
export function targetWidths(preset: readonly number[], sourceWidth: number): number[] {
  const fit = preset.filter((w) => w <= sourceWidth);
  const largest = preset[preset.length - 1] ?? sourceWidth;
  if (sourceWidth < largest && !fit.includes(sourceWidth)) fit.push(sourceWidth);
  return fit.length
    ? [...new Set(fit)].sort((a, b) => a - b)
    : [Math.max(1, Math.round(sourceWidth))];
}

/** Height for a width, keeping the aspect ratio. */
export function scaledHeight(srcW: number, srcH: number, w: number): number {
  return Math.max(1, Math.round((srcH * w) / srcW));
}

/** Every media directory referenced by the three content docs (for safe cleanup). */
export function collectAssetPaths(
  settings?: SettingsDoc | null,
  gallery?: GalleryDoc | null,
  posts?: PostsDoc | null,
): Set<string> {
  const paths = new Set<string>();
  const add = (a: ImageAsset | null | undefined) => {
    if (a) paths.add(a.path);
  };
  if (settings) {
    add(settings.brand.logoFull);
    add(settings.brand.logoMark);
    add(settings.home.about.image);
    add(settings.seo.ogImage);
    settings.categories.forEach((c) => add(c.coverImage));
  }
  gallery?.designs.forEach((d) => add(d.image));
  posts?.posts.forEach((p) => add(p.image));
  return paths;
}
