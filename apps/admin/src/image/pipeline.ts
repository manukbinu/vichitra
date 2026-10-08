import {
  CACHE_CONTROL,
  CONTENT_TYPES,
  IMAGE_PRESETS,
  ImageAsset,
  newAssetPath,
  variantKey,
  type ContentStore,
  type ImagePreset,
} from '@vichitra/shared';
import { createLimiter } from '@/lib/async';
import { newAssetId } from '@/lib/ids';
import { ImageError, imageFileProblem } from './math';
import { domEnv, offscreenEnv, processImage, type ProcessedImage } from './process';
import type { WorkerRequest, WorkerResponse } from './protocol';

/** At most 4 variant uploads in flight across the whole app. */
const uploadLimit = createLimiter(4);

let worker: Worker | null = null;
let workerBroken = false;
let nextRequest = 1;
const waiting = new Map<
  number,
  { resolve: (r: ProcessedImage) => void; reject: (e: Error) => void }
>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined')
    return null;
  if (!worker) {
    try {
      worker = new Worker(new URL('./process.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        const pending = waiting.get(msg.id);
        if (!pending) return;
        waiting.delete(msg.id);
        if (msg.ok) pending.resolve(msg.result);
        else pending.reject(msg.userFacing ? new ImageError(msg.message) : new Error(msg.message));
      };
      worker.onerror = () => {
        workerBroken = true;
        for (const p of waiting.values()) p.reject(new Error('worker failed'));
        waiting.clear();
        worker?.terminate();
        worker = null;
      };
    } catch {
      workerBroken = true;
      return null;
    }
  }
  return worker;
}

/** Resize + encode in a Worker; falls back to the main thread when Workers/OffscreenCanvas fail. */
export async function processInBrowser(file: Blob, preset: ImagePreset): Promise<ProcessedImage> {
  const w = getWorker();
  if (w) {
    try {
      return await new Promise<ProcessedImage>((resolve, reject) => {
        const id = nextRequest++;
        waiting.set(id, { resolve, reject });
        w.postMessage({ id, file, preset } satisfies WorkerRequest);
      });
    } catch (e) {
      if (e instanceof ImageError) throw e;
      workerBroken = true; // e.g. a browser without 2D OffscreenCanvas in workers
    }
  }
  const env = typeof document !== 'undefined' ? domEnv : offscreenEnv;
  return processImage(file, preset, env);
}

/** Upload every variant (create-only, immutable cache) and return the ImageAsset to store in JSON. */
export async function uploadProcessed(
  store: ContentStore,
  processed: ProcessedImage,
  preset: ImagePreset,
  onProgress?: (done: number, total: number) => void,
): Promise<ImageAsset> {
  const path = newAssetPath(IMAGE_PRESETS[preset].kind, newAssetId());
  const asset = ImageAsset.parse({
    path,
    ext: processed.ext,
    widths: processed.variants.map((v) => v.width),
    width: processed.width,
    height: processed.height,
    dominant: processed.dominant,
    hasAlpha: processed.hasAlpha,
  });
  const total = processed.variants.length;
  let done = 0;
  const uploaded: string[] = [];
  try {
    await Promise.all(
      processed.variants.map((v) =>
        uploadLimit(async () => {
          const key = variantKey(asset, v.width);
          await store.putFile(key, v.blob, {
            contentType: CONTENT_TYPES[asset.ext],
            cacheControl: CACHE_CONTROL.immutable,
          });
          uploaded.push(key);
          onProgress?.(++done, total);
        }),
      ),
    );
  } catch (e) {
    // Don't leave half an image behind.
    await Promise.allSettled(uploaded.map((key) => store.deleteFile(key)));
    throw e;
  }
  return asset;
}

export type UploadStage = 'checking' | 'processing' | 'uploading';

/** Validate → resize/encode → upload. Throws ImageError with an owner-friendly message. */
export async function prepareAndUpload(
  store: ContentStore,
  file: File,
  preset: ImagePreset,
  onProgress?: (stage: UploadStage, fraction: number) => void,
): Promise<{ asset: ImageAsset; warnings: string[] }> {
  onProgress?.('checking', 0);
  const problem = imageFileProblem(file);
  if (problem) throw new ImageError(problem);
  onProgress?.('processing', 0.1);
  const processed = await processInBrowser(file, preset);
  onProgress?.('uploading', 0.4);
  const asset = await uploadProcessed(store, processed, preset, (done, total) =>
    onProgress?.('uploading', 0.4 + 0.6 * (done / total)),
  );
  return { asset, warnings: processed.warnings };
}
