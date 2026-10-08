import { toast } from 'sonner';
import { CONTENT_INVALIDATION_PATH } from '@vichitra/shared';
import type { Invalidator } from '@/adapters/invalidate/types';

export const SAVED_LIVE_NOW = 'Saved — live on the website now.';
export const SAVED_LIVE_SOON = 'Saved — live on the website within about a minute.';
const TOAST_ID = 'publish';
/** CloudFront allows 15 wildcard invalidation paths in flight; stay well below. */
const MAX_MEDIA_PATHS = 10;

/** Many media directories → one '/media/*' pattern (one invalidation path either way). */
export function collapsePaths(paths: Iterable<string>): string[] {
  const unique = [...new Set(paths)];
  const media = unique.filter((p) => p.startsWith('/media/'));
  if (media.length <= MAX_MEDIA_PATHS) return unique;
  return [...unique.filter((p) => !p.startsWith('/media/')), '/media/*'];
}

/**
 * Saves are live in S3 immediately; the CDN edge keeps JSON for up to 60s. After a save
 * we invalidate '/content/*' (debounced 1s so a burst of saves costs one invalidation)
 * and tell the owner whether the change is visible now or within a minute.
 */
export class Publisher {
  private readonly paths = new Set<string>();
  private announce = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly invalidate: Invalidator,
    private readonly delayMs = 1000,
  ) {}

  /** A content JSON was saved. */
  contentSaved(options: { announce?: boolean } = {}): void {
    this.paths.add(CONTENT_INVALIDATION_PATH);
    if (options.announce !== false) {
      this.announce = true;
      toast.loading('Saved — updating the website…', { id: TOAST_ID });
    }
    this.schedule();
  }

  /** Media files were deleted: drop their cached copies too (photo-consent removal). */
  mediaRemoved(paths: string[]): void {
    paths.forEach((p) => this.paths.add(p));
    if (paths.length) this.schedule();
  }

  /** "Refresh website now": invalidate content immediately. Resolves true on success. */
  async refreshNow(): Promise<boolean> {
    try {
      await this.invalidate([CONTENT_INVALIDATION_PATH]);
      return true;
    } catch {
      return false;
    }
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.flush();
    }, this.delayMs);
  }

  private async flush(): Promise<void> {
    const paths = collapsePaths(this.paths);
    const announce = this.announce;
    this.paths.clear();
    this.announce = false;
    if (!paths.length) return;
    try {
      await this.invalidate(paths);
      if (announce) toast.success(SAVED_LIVE_NOW, { id: TOAST_ID });
    } catch {
      if (announce) toast.success(SAVED_LIVE_SOON, { id: TOAST_ID });
    }
  }
}
