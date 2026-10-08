/**
 * Web Storage that never throws. Storage can be missing or throw in private windows,
 * with blocked site data, or when the quota is full — the site must still work.
 * Only per-visitor conveniences live here; content is always re-fetched.
 */
export type StorageArea = 'local' | 'session';

export const STORAGE_KEYS = {
  /** Visitor's "Choose your skin" pick for this tab session (read by public/boot.js). */
  theme: 'vi:theme',
  /** {mode, fixed} from the last good settings.json (read by public/boot.js). */
  themeMode: 'vi:theme-mode',
  /** Dismissed announcement-bar post ids (session). */
  dismissed: 'vi:dismissed',
} as const;

export function getStorage(area: StorageArea): Storage | null {
  try {
    return area === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readItem(area: StorageArea, key: string): string | null {
  try {
    return getStorage(area)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeItem(area: StorageArea, key: string, value: string): boolean {
  try {
    const store = getStorage(area);
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeItem(area: StorageArea, key: string): void {
  try {
    getStorage(area)?.removeItem(key);
  } catch {
    /* ignore */
  }
}
