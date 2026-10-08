import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ImageAssetLike } from '@/components/AssetImage';
import { useServices } from '@/data/services';

export interface AssetTracker {
  /** Remember an image that may become unused (a fresh upload, or the one it replaced). */
  track: (asset: ImageAssetLike | null | undefined) => void;
  /** Delete tracked images that no content doc references (after save / on leave). */
  cleanup: () => Promise<void>;
}

/**
 * Keeps the media folder tidy for forms with image fields: replaced images and uploads
 * that were never saved are removed once nothing references them. The janitor waits for
 * pending saves and re-checks every doc first, so an image in use is never deleted.
 */
export function useAssetTracker(): AssetTracker {
  const { janitor } = useServices();
  const tracked = useRef(new Map<string, ImageAssetLike>());

  const track = useCallback((asset: ImageAssetLike | null | undefined) => {
    if (asset) tracked.current.set(asset.path, asset);
  }, []);

  const cleanup = useCallback(async () => {
    const list = [...tracked.current.values()];
    tracked.current.clear();
    await janitor.purge(list, { invalidate: true });
  }, [janitor]);

  useEffect(() => () => void cleanup(), [cleanup]);

  return useMemo(() => ({ track, cleanup }), [track, cleanup]);
}
