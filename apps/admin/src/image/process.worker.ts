import { offscreenEnv, processImage } from './process';
import type { WorkerRequest, WorkerResponse } from './protocol';

/** Image processing off the main thread so the page stays responsive on phones. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
}

// The app's tsconfig uses the DOM lib; describe just the worker bits we use.
const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const { id, file, preset } = event.data;
  processImage(file, preset, offscreenEnv).then(
    (result) => scope.postMessage({ id, ok: true, result }),
    (e: unknown) =>
      scope.postMessage({
        id,
        ok: false,
        message: e instanceof Error ? e.message : String(e),
        userFacing: e instanceof Error && e.name === 'ImageError',
      }),
  );
};
