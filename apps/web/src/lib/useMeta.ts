import { useEffect } from 'react';
import type { SettingsDoc } from '@vichitra/shared';

/** Set a <meta name> value; returns a function restoring the previous state. */
function setMeta(name: string, content: string): () => void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  const previous = el ? el.content : null;
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.append(el);
  }
  el.content = content;
  const node = el;
  return () => {
    if (previous === null) node.remove();
    else node.content = previous;
  };
}

/**
 * Runtime <title>/description for client-side navigation. The prerendered route shells
 * (scripts/shells.ts) carry the same values for crawlers and link previews.
 */
export function useMeta(
  settings: SettingsDoc | null,
  page: { title?: string; description?: string; noindex?: boolean },
): void {
  const { title, description, noindex = false } = page;
  useEffect(() => {
    if (!settings) return;
    document.title = title
      ? settings.seo.titleTemplate.replace('%s', title)
      : settings.seo.siteTitle;
    const restoreDescription = setMeta('description', description || settings.seo.description);
    const restoreRobots = noindex ? setMeta('robots', 'noindex') : null;
    return () => {
      restoreDescription();
      restoreRobots?.();
    };
  }, [settings, title, description, noindex]);
}
