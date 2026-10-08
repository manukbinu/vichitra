import { REVIEW_LABELS } from '@vichitra/shared';

/**
 * `meta.needsReview` holds settings paths awaiting the owner's confirmation (e.g.
 * 'contact.hours'). Saving a section confirms everything under it: saving 'contact'
 * removes 'contact.address', 'contact.hours' and 'contact.email'.
 */
export function removeReviewed(list: readonly string[], paths: readonly string[]): string[] {
  const keys = paths.filter(Boolean);
  if (!keys.length) return [...list];
  return list.filter((entry) => !keys.some((p) => entry === p || entry.startsWith(`${p}.`)));
}

export function reviewLabel(key: string): string {
  return REVIEW_LABELS[key] ?? key;
}

/** Settings page where a needsReview item is fixed. */
export function reviewRoute(key: string): string {
  if (key.startsWith('contact.address') || key.startsWith('contact.hours'))
    return '/settings/hours';
  if (key === 'brand.logo') return '/settings/brand';
  return `/settings/${key.split('.')[0] ?? ''}`;
}
