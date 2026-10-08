import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

/** Subscribe to a media query (SSR-safe default `false`). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Whether an element is in (or near) the viewport. Used to pause ambient CSS effects
 * offscreen and to show the floating booking pill. No scroll listeners.
 */
export function useInView<T extends Element>(
  ref: RefObject<T | null>,
  { rootMargin = '0px', initial = true }: { rootMargin?: string; initial?: boolean } = {},
): boolean {
  const [inView, setInView] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) setInView(entry.isIntersecting);
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return inView;
}

/** Run once the browser is idle (Home warms the gallery this way). */
export function onIdle(fn: () => void, timeout = 2500): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 1200);
  return () => window.clearTimeout(id);
}

/** Masonry columns: 2 on phones, 3 on tablets, 4 on desktop (matches columnsForWidth()). */
export function useMasonryColumns(): 2 | 3 | 4 {
  const three = useMediaQuery('(min-width: 48rem)');
  const four = useMediaQuery('(min-width: 72rem)');
  return four ? 4 : three ? 3 : 2;
}
