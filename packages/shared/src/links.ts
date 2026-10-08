/**
 * Link safety. Admin-entered links are validated on save (zod) AND again at render
 * on the public site (fail-closed): a bad value is simply not rendered as a link.
 * Never rely on React alone to block `javascript:` URLs.
 */
// eslint-disable-next-line no-control-regex -- deliberately rejects control characters in links
const CONTROL_OR_SPACE = /[\u0000- \u007f-\u009f]/;

export function isHttpsUrl(value: string): boolean {
  if (CONTROL_OR_SPACE.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.includes('.');
  } catch {
    return false;
  }
}

/** Allowed: https://…, site-relative /path (not //host), #anchor, tel:+digits, mailto:. */
export function isSafeHref(value: string): boolean {
  if (!value || value.length > 500 || CONTROL_OR_SPACE.test(value)) return false;
  if (value.startsWith('https://')) return isHttpsUrl(value);
  if (/^\/(?!\/)/.test(value)) return true;
  if (/^#[\w-]*$/.test(value)) return true;
  if (/^tel:\+\d{8,15}$/.test(value)) return true;
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
  return false;
}

export function safeHref(value: string | null | undefined): string | null {
  return value && isSafeHref(value) ? value : null;
}

export function isMapEmbedUrl(value: string): boolean {
  return isHttpsUrl(value) && /^https:\/\/www\.google\.com\/maps\/embed\?/.test(value);
}

/** Opens a Google Maps search for an address (used when no explicit maps URL is set). */
export function mapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
