import { createContext } from 'react';
import type { DocKind, GalleryDoc, PostsDoc, SettingsDoc } from '@vichitra/shared';
import type { DocSource } from './load.ts';

export type GalleryState = 'idle' | 'loading' | 'ready';

export interface ContentValue {
  /** null only during the very first visit, until settings.json (or the seed) arrives. */
  settings: SettingsDoc | null;
  posts: PostsDoc | null;
  /** Loaded lazily: category pages request it; Home requests it when idle. */
  gallery: GalleryDoc | null;
  galleryState: GalleryState;
  sources: Partial<Record<DocKind, DocSource>>;
  requestGallery: () => void;
}

export const ContentContext = createContext<ContentValue | null>(null);

/** Shared clock for post statuses: ticks every 60s and when the tab becomes visible. */
export const ClockContext = createContext<Date | null>(null);
