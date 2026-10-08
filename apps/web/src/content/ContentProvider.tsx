import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DocKind, DocMap } from '@vichitra/shared';
import { rememberThemeMode } from '@/theme/theme.ts';
import { ClockContext, ContentContext, type ContentValue, type GalleryState } from './context.ts';
import {
  browserDeps,
  fetchDoc,
  loadDoc,
  readCachedDoc,
  writeCachedDoc,
  type DocSource,
  type LoadDeps,
} from './load.ts';

/** When a tab comes back after this long, quietly revalidate the content files. */
const REVALIDATE_AFTER_MS = 5 * 60_000;
const TICK_MS = 60_000;

interface DocsState {
  settings: DocMap['settings'] | null;
  posts: DocMap['posts'] | null;
  gallery: DocMap['gallery'] | null;
  galleryState: GalleryState;
  sources: Partial<Record<DocKind, DocSource>>;
}

function withDoc<K extends DocKind>(
  s: DocsState,
  kind: K,
  data: DocMap[K],
  source: DocSource,
): DocsState {
  const sources = { ...s.sources, [kind]: source };
  if (kind === 'settings') return { ...s, settings: data as DocMap['settings'], sources };
  if (kind === 'posts') return { ...s, posts: data as DocMap['posts'], sources };
  return { ...s, gallery: data as DocMap['gallery'], galleryState: 'ready', sources };
}

/**
 * Loads settings + posts at boot (rendering the last good copy immediately on repeat
 * visits), the gallery on demand, and keeps them fresh when the tab returns.
 */
export function ContentProvider({ children, deps }: { children: ReactNode; deps?: LoadDeps }) {
  const [io] = useState<LoadDeps>(() => deps ?? browserDeps());
  const [state, setState] = useState<DocsState>(() => {
    const settings = readCachedDoc('settings', io.storage);
    const posts = readCachedDoc('posts', io.storage);
    return {
      settings,
      posts,
      gallery: null,
      galleryState: 'idle',
      sources: { ...(settings && { settings: 'cache' }), ...(posts && { posts: 'cache' }) },
    };
  });
  const galleryRequested = useRef(false);
  const lastFetch = useRef(0);

  const apply = useCallback(<K extends DocKind>(kind: K, data: DocMap[K], source: DocSource) => {
    if (kind === 'settings' && source !== 'seed')
      rememberThemeMode((data as DocMap['settings']).theme);
    setState((s) => withDoc(s, kind, data, source));
  }, []);

  const load = useCallback(
    (kind: DocKind) => {
      void loadDoc(kind, io).then(({ data, source }) => apply(kind, data, source));
    },
    [io, apply],
  );

  /** Background refresh: only a valid network copy may replace what is on screen. */
  const revalidate = useCallback(
    (kind: DocKind) => {
      void fetchDoc(kind, io).then((data) => {
        if (!data) return;
        writeCachedDoc(kind, data, io.storage);
        apply(kind, data, 'network');
      });
    },
    [io, apply],
  );

  useEffect(() => {
    lastFetch.current = Date.now();
    load('settings');
    load('posts');
  }, [load]);

  useEffect(() => {
    const onVisible = () => {
      if (
        document.visibilityState !== 'visible' ||
        Date.now() - lastFetch.current < REVALIDATE_AFTER_MS
      )
        return;
      lastFetch.current = Date.now();
      revalidate('settings');
      revalidate('posts');
      if (galleryRequested.current) revalidate('gallery');
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [revalidate]);

  const requestGallery = useCallback(() => {
    if (galleryRequested.current) return;
    galleryRequested.current = true;
    const cached = readCachedDoc('gallery', io.storage);
    setState((s) =>
      cached
        ? withDoc(s, 'gallery', cached, 'cache')
        : { ...s, galleryState: s.gallery ? s.galleryState : 'loading' },
    );
    load('gallery');
  }, [io, load]);

  const value = useMemo<ContentValue>(
    () => ({ ...state, requestGallery }),
    [state, requestGallery],
  );
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

/** Ticks every minute and when the tab becomes visible, so post statuses stay true. */
export function ClockProvider({ children, fixedNow }: { children: ReactNode; fixedNow?: Date }) {
  const [now, setNow] = useState<Date>(() => fixedNow ?? new Date());
  useEffect(() => {
    if (fixedNow) return;
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fixedNow]);
  return <ClockContext.Provider value={fixedNow ?? now}>{children}</ClockContext.Provider>;
}
