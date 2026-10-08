import { useContext, useEffect } from 'react';
import type { SettingsDoc } from '@vichitra/shared';
import { ClockContext, ContentContext, type ContentValue } from './context.ts';

/** Only used when a component renders without <ClockProvider> (isolated tests). */
const FALLBACK_NOW = new Date();

export function useContent(): ContentValue {
  const value = useContext(ContentContext);
  if (!value) throw new Error('useContent must be used inside <ContentProvider>');
  return value;
}

/** Settings for components rendered below the layout's "settings ready" gate. */
export function useSettings(): SettingsDoc {
  const { settings } = useContent();
  if (!settings) throw new Error('settings not loaded yet');
  return settings;
}

/** Gallery for pages that need it; triggers the lazy load on mount. */
export function useGallery() {
  const { gallery, galleryState, requestGallery } = useContent();
  useEffect(() => requestGallery(), [requestGallery]);
  return { gallery, galleryState };
}

export function useNow(): Date {
  return useContext(ClockContext) ?? FALLBACK_NOW;
}
