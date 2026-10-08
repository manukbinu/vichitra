import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import {
  CATEGORY_META,
  dailyTheme,
  isCategoryId,
  type CategoryId,
  type SettingsDoc,
} from '@vichitra/shared';
import { STORAGE_KEYS, readItem, removeItem, writeItem } from '@/lib/storage.ts';

/**
 * Skin state. public/boot.js picks the first theme before paint; from then on the app
 * owns it with the same precedence:
 *   route-forced (/agni /chandra /kaal, 404 → kaal) > visitor's session choice > settings.theme
 * ("daily" rotates by IST date, "fixed" pins one skin).
 */

let choice: CategoryId | null = readChoice();
const listeners = new Set<() => void>();

function readChoice(): CategoryId | null {
  const raw = readItem('session', STORAGE_KEYS.theme);
  return isCategoryId(raw) ? raw : null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSkinChoice(): CategoryId | null {
  return choice;
}

/** The visitor's "Choose your skin" pick, kept for this tab session only. */
export function setSkinChoice(next: CategoryId | null): void {
  choice = next;
  if (next) writeItem('session', STORAGE_KEYS.theme, next);
  else removeItem('session', STORAGE_KEYS.theme);
  listeners.forEach((l) => l());
}

export function useSkinChoice(): CategoryId | null {
  return useSyncExternalStore(subscribe, getSkinChoice, () => null);
}

/** Theme from the owner's setting (daily rotation by IST day, or fixed). */
export function themeFromSettings(theme: SettingsDoc['theme'], now: Date): CategoryId {
  return theme.mode === 'fixed' ? theme.fixed : dailyTheme(now);
}

/** Cache the owner's theme mode so boot.js can honour "fixed" before settings arrive. */
export function rememberThemeMode(theme: SettingsDoc['theme']): void {
  writeItem(
    'local',
    STORAGE_KEYS.themeMode,
    JSON.stringify({ mode: theme.mode, fixed: theme.fixed }),
  );
}

/** Apply a skin to <html> and the browser chrome colour. */
export function applyTheme(id: CategoryId): void {
  const root = document.documentElement;
  if (root.dataset.theme !== id) root.dataset.theme = id;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', CATEGORY_META[id].themeColor);
}

export function currentDomTheme(): CategoryId | null {
  const t = typeof document === 'undefined' ? null : document.documentElement.dataset.theme;
  return isCategoryId(t) ? t : null;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Re-skin the page from the control the visitor tapped: a View Transition whose new
 * snapshot is revealed by an expanding ink-bloom circle. Instant swap when View
 * Transitions are unsupported or the visitor prefers reduced motion.
 */
export function reskin(next: CategoryId, origin: Element | null): void {
  const commit = () => {
    flushSync(() => setSkinChoice(next));
    applyTheme(next);
  };
  if (prefersReducedMotion() || typeof document.startViewTransition !== 'function') {
    commit();
    return;
  }
  const rect = origin?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  const transition = document.startViewTransition(commit);
  transition.ready
    .then(() => {
      const root = document.documentElement;
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 820,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
      root.animate(
        { filter: ['brightness(1)', 'brightness(0.55)'], transform: ['scale(1)', 'scale(0.985)'] },
        {
          duration: 820,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
          pseudoElement: '::view-transition-old(root)',
        },
      );
    })
    .catch(() => {
      /* transition skipped (e.g. a second tap): the DOM is already updated */
    });
}
