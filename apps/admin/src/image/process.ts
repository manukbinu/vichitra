import { IMAGE_LIMITS, IMAGE_PRESETS, type ImageExt, type ImagePreset } from '@vichitra/shared';
import {
  averageColor,
  coverCrop,
  fitWithin,
  hasTransparency,
  ImageError,
  planVariants,
  sourceWarnings,
  stepDownWidths,
} from './math';

/**
 * Decode → orient → (cap at 4096 px) → resize per preset → encode. Runs inside a module
 * Worker with OffscreenCanvas, or on the main thread with <canvas> as a fallback.
 * Re-encoding from pixels drops all EXIF metadata, including GPS location.
 */

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export interface CanvasEnv {
  create(width: number, height: number): AnyCanvas;
  encode(canvas: AnyCanvas, type: string, quality: number): Promise<Blob>;
}

export const offscreenEnv: CanvasEnv = {
  create: (w, h) => new OffscreenCanvas(w, h),
  encode: (canvas, type, quality) => (canvas as OffscreenCanvas).convertToBlob({ type, quality }),
};

export const domEnv: CanvasEnv = {
  create: (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  },
  encode: (canvas, type, quality) =>
    new Promise<Blob>((resolve, reject) =>
      (canvas as HTMLCanvasElement).toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new ImageError('The browser could not encode this image.')),
        type,
        quality,
      ),
    ),
};

export interface ProcessedVariant {
  width: number;
  height: number;
  blob: Blob;
}

export interface ProcessedImage {
  ext: ImageExt;
  variants: ProcessedVariant[];
  /** Size of the largest variant. */
  width: number;
  height: number;
  dominant: string;
  hasAlpha: boolean;
  sourceWidth: number;
  sourceHeight: number;
  warnings: string[];
}

const MIME: Record<ImageExt, string> = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const FALLBACK_JPEG_QUALITY = 0.82;

function context(canvas: AnyCanvas): Ctx2D {
  const ctx = canvas.getContext('2d', { alpha: true }) as Ctx2D | null;
  if (!ctx)
    throw new ImageError('This browser cannot process images. Please try Chrome or Safari.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

/** Step-down resize of a region of `source` into a new canvas of (tw × th). */
function resize(
  env: CanvasEnv,
  source: CanvasImageSource,
  region: { sx: number; sy: number; sw: number; sh: number },
  tw: number,
  th: number,
  background?: string,
): AnyCanvas {
  let current: CanvasImageSource = source;
  let cur = { ...region };
  for (const w of stepDownWidths(Math.round(region.sw), tw)) {
    const h = w === tw ? th : Math.max(1, Math.round((region.sh * w) / region.sw));
    const canvas = env.create(w, h);
    const ctx = context(canvas);
    if (background && w === tw) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(current, cur.sx, cur.sy, cur.sw, cur.sh, 0, 0, w, h);
    current = canvas;
    cur = { sx: 0, sy: 0, sw: w, sh: h };
  }
  return current as AnyCanvas;
}

export async function processImage(
  file: Blob,
  presetName: ImagePreset,
  env: CanvasEnv,
): Promise<ProcessedImage> {
  const preset = IMAGE_PRESETS[presetName];
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImageError('This image could not be opened. Please try a JPEG or PNG file.');
  }
  try {
    // 1. Cap the working size so a 48 MP photo doesn't exhaust a phone's memory.
    const fit = fitWithin(bitmap.width, bitmap.height, IMAGE_LIMITS.maxDecodeEdge);
    const source: CanvasImageSource =
      fit.width === bitmap.width
        ? bitmap
        : resize(
            env,
            bitmap,
            { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height },
            fit.width,
            fit.height,
          );
    const full = { sx: 0, sy: 0, sw: fit.width, sh: fit.height };

    // 2. Dominant colour + transparency from a tiny copy.
    const sample = resize(
      env,
      source,
      full,
      24,
      Math.max(1, Math.round((24 * fit.height) / fit.width)),
    );
    const pixels = context(sample).getImageData(0, 0, sample.width, sample.height).data;
    const sourceAlpha = file.type !== 'image/jpeg' && hasTransparency(pixels);
    const dominant = averageColor(pixels);

    // 3. Sizes (the og preset is a centred 1200×630 crop).
    const region =
      'crop' in preset ? coverCrop(fit.width, fit.height, preset.crop.w, preset.crop.h) : full;
    const plan = planVariants(presetName, fit.width, fit.height);

    // 4. Format: WebP where the browser can encode it (Safari can't → JPEG, or PNG for logos with alpha).
    let ext: ImageExt;
    let quality: number = preset.quality;
    const first = plan[0];
    if (!first) throw new ImageError('Nothing to encode.');
    let firstBlob: Blob | null = null;
    if (presetName === 'og') {
      ext = 'jpg';
    } else {
      const probe = await env.encode(
        resize(env, source, region, first.width, first.height),
        MIME.webp,
        quality,
      );
      if (probe.type === MIME.webp) {
        ext = 'webp';
        firstBlob = probe;
      } else if (preset.keepAlpha && sourceAlpha) {
        ext = 'png';
      } else {
        ext = 'jpg';
        quality = FALLBACK_JPEG_QUALITY;
      }
    }
    // JPEG has no transparency: put transparent artwork on white rather than black.
    const background = ext === 'jpg' && sourceAlpha ? '#FFFFFF' : undefined;

    const variants: ProcessedVariant[] = [];
    for (const [i, size] of plan.entries()) {
      const blob =
        i === 0 && firstBlob
          ? firstBlob
          : await env.encode(
              resize(env, source, region, size.width, size.height, background),
              MIME[ext],
              quality,
            );
      variants.push({ ...size, blob });
    }
    const largest = plan[plan.length - 1] ?? first;
    return {
      ext,
      variants,
      width: largest.width,
      height: largest.height,
      dominant,
      hasAlpha: sourceAlpha && ext !== 'jpg',
      sourceWidth: fit.width,
      sourceHeight: fit.height,
      warnings: sourceWarnings(presetName, bitmap.width),
    };
  } finally {
    bitmap.close();
  }
}
