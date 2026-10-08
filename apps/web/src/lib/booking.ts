import {
  fillTemplate,
  formatIstRange,
  telLink,
  waLink,
  type CategoryId,
  type Design,
  type Post,
  type SettingsDoc,
} from '@vichitra/shared';
import { categoryName } from './copy.ts';

/**
 * Booking = WhatsApp + phone only. Messages come from the owner's templates in
 * settings.contact.whatsappTemplates; links are built with the shared helpers.
 */

/** Current site origin (never a hard-coded domain). */
export function siteOrigin(): string {
  return typeof window === 'undefined' ? '' : window.location.origin;
}

export function callHref(settings: SettingsDoc): string {
  return telLink(settings.contact.phone);
}

export function generalWhatsAppHref(settings: SettingsDoc, category?: CategoryId): string {
  const message = fillTemplate(settings.contact.whatsappTemplates.general, {
    brand: settings.brand.name,
    category: category ? categoryName(settings, category) : undefined,
  });
  return waLink(settings.contact.whatsappNumber, message);
}

export function customWhatsAppHref(settings: SettingsDoc): string {
  return waLink(
    settings.contact.whatsappNumber,
    fillTemplate(settings.contact.whatsappTemplates.custom, { brand: settings.brand.name }),
  );
}

/** Shareable deep link to a design: /<category>?d=<code> on this origin. */
export function designLink(
  design: Pick<Design, 'category' | 'code'>,
  origin = siteOrigin(),
): string {
  return `${origin}/${design.category}?d=${encodeURIComponent(design.code)}`;
}

export function designMessage(
  settings: SettingsDoc,
  design: Pick<Design, 'category' | 'code' | 'title'>,
  origin = siteOrigin(),
): string {
  return fillTemplate(settings.contact.whatsappTemplates.design, {
    brand: settings.brand.name,
    code: design.code,
    title: design.title,
    category: categoryName(settings, design.category),
    link: designLink(design, origin),
  });
}

/** "Book this design on WhatsApp" — message pre-filled with code, title and link. */
export function designWhatsAppHref(
  settings: SettingsDoc,
  design: Pick<Design, 'category' | 'code' | 'title'>,
  origin = siteOrigin(),
): string {
  return waLink(settings.contact.whatsappNumber, designMessage(settings, design, origin));
}

export function postWhatsAppHref(
  settings: SettingsDoc,
  post: Post,
  now: Date,
  origin = siteOrigin(),
): string {
  const message = fillTemplate(settings.contact.whatsappTemplates.post, {
    brand: settings.brand.name,
    title: post.title,
    code: post.couponCode ?? undefined,
    link: `${origin}/events#${post.id}`,
    date: formatIstRange(post.startAt, post.endAt, post.allDay, now),
  });
  return waLink(settings.contact.whatsappNumber, message);
}
