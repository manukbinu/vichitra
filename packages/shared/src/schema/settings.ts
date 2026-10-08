import { z } from 'zod';
import { CATEGORY_IDS } from '../categories.ts';
import { ImageAsset } from './image.ts';
import {
  CategoryIdSchema,
  DocMeta,
  HHmm,
  HttpsUrl,
  Id,
  MapEmbedUrl,
  OptHttpsUrl,
  PhoneE164,
  reqText,
  text,
} from './primitives.ts';

/**
 * content/settings.json — every customer-visible string on the public site that is
 * not a gallery design or a post. Rule: fields added after v1 MUST have .default().
 */

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const Day = z.enum(DAYS);

export const Brand = z.object({
  name: reqText(60),
  tagline: text(80),
  /** Full logo (emblem + wordmark). null → bundled default SVG. */
  logoFull: ImageAsset.nullable().default(null),
  /** Circular trishul mark only. null → bundled default SVG. */
  logoMark: ImageAsset.nullable().default(null),
  logoAlt: text(160),
});

export const WhatsAppTemplates = z.object({
  /** Tokens: {brand} {code} {title} {category} {link} {date} — unknown tokens are removed. */
  general: reqText(500),
  design: reqText(500),
  post: reqText(500),
  custom: reqText(500),
});

export const OpeningHours = z
  .object({ day: Day, closed: z.boolean(), open: HHmm, close: HHmm })
  .refine((h) => h.closed || h.close > h.open, {
    message: 'Closing time must be after opening time',
    path: ['close'],
  });

export const Address = z.object({
  lines: z.array(text(120)).max(4),
  city: text(60),
  state: text(60),
  postalCode: text(12),
  country: text(60),
  /** Hidden until the owner confirms the real address. */
  showOnSite: z.boolean(),
});

export const Contact = z.object({
  phone: PhoneE164,
  phoneDisplay: reqText(30),
  whatsappNumber: PhoneE164,
  whatsappTemplates: WhatsAppTemplates,
  email: z.union([z.email('Invalid email'), z.literal('')]).default(''),
  address: Address,
  mapsUrl: OptHttpsUrl.default(''),
  mapEmbedUrl: MapEmbedUrl.default(''),
  hours: z
    .array(OpeningHours)
    .length(7)
    .refine((hs) => DAYS.every((d, i) => hs[i]?.day === d), 'Hours must list Monday to Sunday'),
  /** Hidden until the owner confirms real hours. */
  hoursShowOnSite: z.boolean(),
  hoursNote: text(160),
});

export const SOCIAL_PLATFORMS = [
  'facebook',
  'youtube',
  'x',
  'threads',
  'pinterest',
  'google',
  'other',
] as const;

export const Socials = z.object({
  instagram: z.object({ handle: text(40), url: OptHttpsUrl }),
  others: z
    .array(z.object({ platform: z.enum(SOCIAL_PLATFORMS), label: text(40), url: HttpsUrl }))
    .max(8)
    .default([]),
});

const optDays = z.int().min(1).max(365).nullable();
const optMinutes = z.int().min(1).max(600).nullable();

/**
 * Structured facts. The site renders "Lasts 5–7 days" only when BOTH numbers are set;
 * otherwise it shows `fallback`, so customers never see a literal placeholder like "X–Y".
 */
export const Facts = z.object({
  productLabel: text(60),
  longevity: z
    .object({ minDays: optDays, maxDays: optDays, fallback: reqText(160) })
    .refine((l) => l.minDays === null || l.maxDays === null || l.maxDays >= l.minDays, {
      message: 'Max must be ≥ min',
      path: ['maxDays'],
    }),
  applicationTime: z
    .object({ minMinutes: optMinutes, maxMinutes: optMinutes, fallback: reqText(160) })
    .refine((t) => t.minMinutes === null || t.maxMinutes === null || t.maxMinutes >= t.minMinutes, {
      message: 'Max must be ≥ min',
      path: ['maxMinutes'],
    }),
});

export const STEP_ICONS = [
  'browse',
  'whatsapp',
  'sparkle',
  'refresh',
  'clock',
  'calendar',
] as const;

export const Home = z.object({
  hero: z.object({
    eyebrow: text(60),
    subheadline: text(240),
    primaryCtaLabel: reqText(30),
    secondaryCtaLabel: reqText(30),
    chooserLabel: text(40),
  }),
  /** Drives the hero lines; ordered from today's theme on the site. */
  brandMessage: z.object({
    heading: text(60),
    lines: z
      .array(z.object({ category: CategoryIdSchema, text: reqText(80) }))
      .min(1)
      .max(6),
    closing: text(200),
  }),
  manifesto: z.object({ heading: text(80), body: text(1200) }),
  about: z.object({
    heading: text(60),
    body: text(2000),
    image: ImageAsset.nullable().default(null),
    imageAlt: text(160),
  }),
  howItWorks: z.object({
    heading: text(60),
    steps: z
      .array(z.object({ title: reqText(60), body: text(300), icon: z.enum(STEP_ICONS) }))
      .min(1)
      .max(6),
  }),
  whyTemporary: z.object({
    heading: text(60),
    caption: text(120),
    cards: z.array(z.object({ title: reqText(60), body: text(300) })).max(6),
  }),
  featured: z.object({ heading: text(60), body: text(240) }),
  portals: z.object({ heading: text(60), body: text(240) }),
  eventsStrip: z.object({ heading: text(60), linkLabel: text(40) }),
  instagramCta: z.object({ heading: text(60), body: text(240), buttonLabel: reqText(30) }),
  faqHeading: text(60),
  visit: z.object({ heading: text(60), body: text(400) }),
});

export const Pages = z.object({
  /** {category} token available. */
  galleryEmpty: text(200),
  galleryCustomCta: text(160),
  eventsIntro: text(400),
  eventsEmpty: text(200),
  contactHeading: text(80),
  contactBody: text(400),
  notFoundHeading: text(80),
  notFoundBody: text(240),
});

export const Category = z.object({
  id: CategoryIdSchema,
  name: reqText(30),
  meaning: text(40),
  tagline: text(120),
  description: text(1200),
  /** Portal image AND the hero visual when this theme is active. */
  coverImage: ImageAsset.nullable().default(null),
  coverAlt: text(160),
  order: z.int().min(0).max(10),
  visible: z.boolean(),
});

export const FaqItem = z.object({
  id: Id,
  q: reqText(200),
  a: reqText(1500),
  visible: z.boolean(),
});

export const Seo = z.object({
  siteTitle: reqText(70),
  /** Must contain %s, e.g. "%s | Vichitra Ink". */
  titleTemplate: reqText(40).refine((t) => t.includes('%s'), 'Must contain %s'),
  description: text(170),
  /** Single 1200×630 JPEG used for link previews. */
  ogImage: ImageAsset.nullable().default(null),
});

export const Footer = z.object({
  text: text(300),
  disclaimer: reqText(300),
  copyrightName: reqText(60),
});

export const Theme = z.object({
  /** daily: Agni → Chandra → Kaal rotating by IST date. fixed: always `fixed`. */
  mode: z.enum(['daily', 'fixed']),
  fixed: CategoryIdSchema,
});

export const SettingsDoc = z.object({
  schemaVersion: z.literal(1),
  ...DocMeta,
  meta: z
    .object({ needsReview: z.array(z.string().max(80)).max(50).default([]) })
    .default({ needsReview: [] }),
  brand: Brand,
  contact: Contact,
  socials: Socials,
  facts: Facts,
  home: Home,
  pages: Pages,
  categories: z
    .array(Category)
    .length(3)
    .refine(
      (cs) => CATEGORY_IDS.every((id) => cs.some((c) => c.id === id)),
      'Agni, Chandra and Kaal must each appear once',
    ),
  theme: Theme,
  faq: z
    .array(FaqItem)
    .max(30)
    .refine((fs) => new Set(fs.map((f) => f.id)).size === fs.length, 'Duplicate FAQ id'),
  seo: Seo,
  footer: Footer,
});

export type SettingsDoc = z.infer<typeof SettingsDoc>;
export type SettingsDocInput = z.input<typeof SettingsDoc>;
export type Category = z.infer<typeof Category>;
export type FaqItem = z.infer<typeof FaqItem>;
export type Facts = z.infer<typeof Facts>;
export type Contact = z.infer<typeof Contact>;

/** Editable sections of settings.json (one admin form each). */
export const SETTINGS_SECTIONS = [
  'brand',
  'contact',
  'socials',
  'facts',
  'home',
  'pages',
  'categories',
  'theme',
  'faq',
  'seo',
  'footer',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/**
 * Human labels for `meta.needsReview` paths (admin "needs your confirmation" checklist).
 * Saving or confirming a flagged section removes its path.
 */
export const REVIEW_LABELS: Record<string, string> = {
  'brand.name': 'Brand name spelling (Vichitra Ink vs Vichithra)',
  'brand.logo': 'Upload the original logo file (transparent PNG)',
  'contact.address': 'Studio address',
  'contact.hours': 'Opening hours',
  'contact.email': 'Contact email',
  'socials.instagram': 'Instagram account is the studio account',
  'facts.longevity': 'How many days a tattoo lasts',
  'facts.applicationTime': 'How long application takes',
  'home.whyTemporary': 'Benefit claims (no needles, kind to skin)',
  'faq.answers': 'FAQ answers about pain, skin safety and aftercare',
  'categories.covers': 'Cover photos for Agni, Chandra and Kaal',
  'seo.ogImage': 'Link-preview image',
};
