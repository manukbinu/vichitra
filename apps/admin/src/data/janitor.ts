import type { QueryClient } from '@tanstack/react-query';
import {
  assetKeys,
  collectAssetPaths,
  mediaInvalidationPath,
  type ContentStore,
  type ImageAsset,
} from '@vichitra/shared';
import { ensureDoc } from './docs';
import type { Publisher } from './publisher';
import type { DocWriter } from './writer';

type AssetRef = Pick<ImageAsset, 'path' | 'ext' | 'widths'>;

/**
 * Deletes image files that no content doc references any more: images replaced in a
 * form, designs deleted from the gallery (after the Undo window), uploads abandoned
 * without saving. Always re-checks all three docs first, so an image that is still in
 * use anywhere is never removed. (Old versions stay in S3 versioning for 90 days.)
 */
export class MediaJanitor {
  constructor(
    private readonly deps: {
      store: ContentStore;
      queryClient: QueryClient;
      writer: DocWriter;
      publisher: Publisher;
    },
  ) {}

  async purge(
    assets: readonly (AssetRef | null | undefined)[],
    options: { invalidate: boolean },
  ): Promise<number> {
    const candidates = assets.filter((a): a is AssetRef => Boolean(a));
    if (!candidates.length) return 0;
    const { store, queryClient, writer, publisher } = this.deps;
    await writer.idle();
    let referenced: Set<string>;
    try {
      const [settings, gallery, posts] = await Promise.all([
        ensureDoc(queryClient, store, 'settings'),
        ensureDoc(queryClient, store, 'gallery'),
        ensureDoc(queryClient, store, 'posts'),
      ]);
      referenced = collectAssetPaths(settings?.data, gallery?.data, posts?.data);
    } catch {
      return 0; // can't prove the files are unused → keep them
    }
    const orphans = [...new Map(candidates.map((a) => [a.path, a])).values()].filter(
      (a) => !referenced.has(a.path),
    );
    for (const asset of orphans) {
      for (const key of assetKeys(asset)) {
        try {
          await store.deleteFile(key);
        } catch {
          /* an orphaned file is harmless; keep going */
        }
      }
    }
    if (options.invalidate && orphans.length)
      publisher.mediaRemoved(orphans.map((a) => mediaInvalidationPath(a.path)));
    return orphans.length;
  }
}
