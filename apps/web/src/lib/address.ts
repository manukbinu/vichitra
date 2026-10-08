import type { SettingsDoc } from '@vichitra/shared';

/**
 * Street address lines, only when the owner has confirmed it (address.showOnSite).
 * Shared by the site and the route-shell renderer (relative imports only).
 */
export function visibleAddress(settings: SettingsDoc): string[] | null {
  const a = settings.contact.address;
  if (!a.showOnSite) return null;
  const cityLine = [a.city, a.state, a.postalCode].filter(Boolean).join(', ');
  return [...a.lines.filter(Boolean), cityLine].filter(Boolean);
}
