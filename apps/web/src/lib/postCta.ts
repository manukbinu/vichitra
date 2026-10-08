import { safeHref, type Post, type SettingsDoc } from '@vichitra/shared';
import { callHref, postWhatsAppHref } from './booking.ts';
import { UI } from './ui.ts';

export interface CtaLink {
  href: string;
  label: string;
  kind: 'whatsapp' | 'call' | 'link';
  /** Opens another site/app (new tab, rel=noopener). Site-relative links route in-app. */
  external: boolean;
}

/**
 * Resolve a post's call-to-action. Admin links are re-checked with safeHref() at render
 * (fail-closed): an unsafe link simply renders no button.
 */
export function postCta(settings: SettingsDoc, post: Post, now: Date): CtaLink | null {
  const { kind, label } = post.cta;
  if (kind === 'whatsapp')
    return {
      kind,
      href: postWhatsAppHref(settings, post, now),
      label: label || settings.home.hero.primaryCtaLabel,
      external: true,
    };
  if (kind === 'call')
    return {
      kind,
      href: callHref(settings),
      label: label || `${UI.call} ${settings.contact.phoneDisplay}`,
      external: false,
    };
  if (kind === 'link') {
    const href = safeHref(post.cta.href);
    if (!href) return null;
    return { kind, href, label: label || UI.explore, external: href.startsWith('https://') };
  }
  return null;
}
