import type { ImagePreset } from '@vichitra/shared';
import type { ProcessedImage } from './process';

/** Messages between the page and process.worker.ts. */
export interface WorkerRequest {
  id: number;
  file: Blob;
  preset: ImagePreset;
}

export type WorkerResponse =
  | { id: number; ok: true; result: ProcessedImage }
  | { id: number; ok: false; message: string; userFacing: boolean };
