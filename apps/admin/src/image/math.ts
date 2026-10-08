import {
  IMAGE_LIMITS,
  IMAGE_PRESETS,
  scaledHeight,
  targetWidths,
  type ImagePreset,
} from '@vichitra/shared';

/** Pure helpers for the in-browser image pipeline (unit-tested without a canvas). */

export class ImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageError';
  }
}

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

const HEIC_TYPES = ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'];

export function isHeic(file: FileLike): boolean {
  return HEIC_TYPES.includes(file.type.toLowerCase()) || /\.(heic|heif)$/i.test(file.name);
}

/** Check a picked file before decoding it. Returns an owner-friendly message or null. */
export function imageFileProblem(file: FileLike): string | null {
  if (isHeic(file))
    return 'This photo is in HEIC format, which browsers can’t read. Please export as JPEG (on iPhone: Settings › Camera › Formats › Most Compatible, or share it as JPEG) and try again.';
  const accepted = IMAGE_LIMITS.acceptedTypes as readonly string[];
  if (!accepted.includes(file.type.toLowerCase()))
    return file.type === 'image/svg+xml'
      ? 'SVG files are not allowed. Please upload a PNG or JPEG.'
      : 'Please choose a JPEG, PNG or WebP image.';
  if (file.size > IMAGE_LIMITS.maxInputBytes)
    return `This image is too large (${formatBytes(file.size)}). The limit is ${formatBytes(IMAGE_LIMITS.maxInputBytes)}.`;
  if (file.size === 0) return 'This file is empty.';
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Scale (w, h) down so the longest edge is at most `maxEdge` (never up). */
export function fitWithin(
  w: number,
  h: number,
  maxEdge: number,
): { width: number; height: number } {
  const longest = Math.max(w, h);
  if (longest <= maxEdge) return { width: w, height: h };
  const scale = maxEdge / longest;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/**
 * Intermediate widths for a high-quality downscale: halve while more than 2× the target,
 * then the target itself. One big jump with bilinear smoothing looks jagged/moiré.
 */
export function stepDownWidths(sourceWidth: number, targetWidth: number): number[] {
  const steps: number[] = [];
  let w = sourceWidth;
  while (w / 2 > targetWidth * 1.0001 && w > 2) {
    w = Math.round(w / 2);
    if (w <= targetWidth) break;
    steps.push(w);
  }
  steps.push(targetWidth);
  return steps;
}

/** Centered crop of the source that fills a target aspect ratio (CSS object-fit: cover). */
export function coverCrop(srcW: number, srcH: number, aspectW: number, aspectH: number) {
  const target = aspectW / aspectH;
  if (srcW / srcH > target) {
    const sw = srcH * target;
    return { sx: (srcW - sw) / 2, sy: 0, sw, sh: srcH };
  }
  const sh = srcW / target;
  return { sx: 0, sy: (srcH - sh) / 2, sw: srcW, sh };
}

export interface VariantPlan {
  width: number;
  height: number;
}

/** Output sizes for a preset, never upscaling (the og preset is a fixed 1200×630 crop). */
export function planVariants(preset: ImagePreset, srcW: number, srcH: number): VariantPlan[] {
  const p = IMAGE_PRESETS[preset];
  if ('crop' in p) {
    const crop = coverCrop(srcW, srcH, p.crop.w, p.crop.h);
    const width = Math.min(p.crop.w, Math.round(crop.sw));
    return [{ width, height: Math.max(1, Math.round((width * p.crop.h) / p.crop.w)) }];
  }
  return targetWidths(p.widths, srcW).map((width) => ({
    width,
    height: scaledHeight(srcW, srcH, width),
  }));
}

const hex2 = (n: number) =>
  Math.round(Math.max(0, Math.min(255, n)))
    .toString(16)
    .padStart(2, '0');

export function toHex(r: number, g: number, b: number): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
}

/** Average colour of RGBA pixels, weighted by alpha (transparent pixels don't count). */
export function averageColor(rgba: ArrayLike<number>, fallback = '#1A1410'): string {
  let r = 0;
  let g = 0;
  let b = 0;
  let weight = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = (rgba[i + 3] ?? 0) / 255;
    if (a === 0) continue;
    r += (rgba[i] ?? 0) * a;
    g += (rgba[i + 1] ?? 0) * a;
    b += (rgba[i + 2] ?? 0) * a;
    weight += a;
  }
  return weight ? toHex(r / weight, g / weight, b / weight) : fallback;
}

/** True if any pixel is noticeably transparent. */
export function hasTransparency(rgba: ArrayLike<number>): boolean {
  for (let i = 3; i < rgba.length; i += 4) if ((rgba[i] ?? 255) < 250) return true;
  return false;
}

/** Owner-facing warnings about the source (shown, never blocking). */
export function sourceWarnings(preset: ImagePreset, sourceWidth: number): string[] {
  const min = preset === 'logo' ? 256 : IMAGE_LIMITS.warnBelowWidth;
  return sourceWidth < min
    ? [
        `This image is small (${sourceWidth} px wide) and may look blurry on large screens. A bigger original is better.`,
      ]
    : [];
}

/**
 * A readable default title from a file name, or null for camera names like
 * IMG_2034.jpg / PXL_20261008.jpg / WhatsApp Image 2026-10-08.jpeg.
 */
export function titleFromFileName(name: string): string | null {
  const base = name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return null;
  if (
    /^(img|dsc|dscn|pxl|photo|image|screenshot|whatsapp image|mvimg|snapchat|signal)\b/i.test(base)
  )
    return null;
  const letters = base.replace(/[^a-z]/gi, '').length;
  if (letters < 3 || letters < base.replace(/\s/g, '').length / 2) return null;
  const titled = base.replace(/\b\w/g, (c) => c.toUpperCase());
  return titled.slice(0, 80);
}
