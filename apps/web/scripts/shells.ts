import {
  CATEGORY_IDS,
  CATEGORY_META,
  DAYS,
  PUBLIC_ROUTES,
  largestUrl,
  safeHref,
  type CategoryId,
  type ImageAsset,
  type SettingsDoc,
} from '@vichitra/shared';
import { visibleAddress } from '../src/lib/address.ts';
import { categoryOf, fill } from '../src/lib/copy.ts';
import { UI } from '../src/lib/ui.ts';

/**
 * Per-route HTML shells for crawlers and link previews (WhatsApp/Instagram unfurls).
 * The SPA is unchanged: each shell is dist/index.html with route-specific <head> tags
 * injected at <!--vi:head--> (replacing everything up to <!--/vi:head--> when present)
 * and a <noscript> fallback at <!--vi:noscript-->. Used by build-shells.ts (local build)
 * and by the deploy script (with the real site URL and indexability).
 *
 * Relative imports only (runs under tsx/node, not Vite).
 */
export interface ShellOptions {
  indexHtml: string;
  settings: SettingsDoc;
  /** Canonical origin, e.g. "https://example.in" (no trailing slash). null → no canonical/sitemap. */
  siteUrl: string | null;
  indexable: boolean;
}

export type ShellFile =
  | 'index.html'
  | 'agni/index.html'
  | 'chandra/index.html'
  | 'kaal/index.html'
  | 'events/index.html'
  | 'contact/index.html'
  | '404.html';

/** Bundled fallback link-preview image (apps/web/public/og-default.png, 1200×630). */
export const DEFAULT_OG_IMAGE = {
  path: '/og-default.png',
  width: 1200,
  height: 630,
  type: 'image/png',
};

const HEAD_START = '<!--vi:head-->';
const HEAD_END = '<!--/vi:head-->';
const NOSCRIPT = '<!--vi:noscript-->';

interface RouteMeta {
  file: ShellFile;
  /** Site path for canonical/og:url; null for the 404 shell. */
  path: string | null;
  /** Page title before the template; null → seo.siteTitle as-is. */
  title: string | null;
  description: string;
  theme: CategoryId | null;
  image: ImageAsset | null;
  imageAlt: string;
  noindex: boolean;
}

/** Escape text for HTML element content and double-quoted attributes. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** JSON for a <script type="application/ld+json"> block: cannot close the script tag. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function normalizeSiteUrl(siteUrl: string | null): string | null {
  if (!siteUrl) return null;
  return siteUrl.replace(/\/+$/, '') || null;
}

/** Collapse whitespace and cap length for meta descriptions. */
function summary(text: string, max = 200): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function routeMetas(settings: SettingsDoc): RouteMeta[] {
  const seoDescription = fill(settings, settings.seo.description);
  const categoryRoutes = CATEGORY_IDS.map((id): RouteMeta => {
    const c = categoryOf(settings, id);
    return {
      file: `${id}/index.html`,
      path: `/${id}`,
      title: c.name,
      description: fill(settings, c.tagline || c.description, id) || seoDescription,
      theme: id,
      image: c.coverImage ?? settings.seo.ogImage,
      imageAlt: c.coverImage ? c.coverAlt : settings.brand.logoAlt,
      noindex: false,
    };
  });
  return [
    {
      file: 'index.html',
      path: '/',
      title: null,
      description: seoDescription,
      theme: null,
      image: settings.seo.ogImage,
      imageAlt: settings.brand.logoAlt,
      noindex: false,
    },
    ...categoryRoutes,
    {
      file: 'events/index.html',
      path: '/events',
      title: fill(settings, settings.home.eventsStrip.heading) || UI.events,
      description: fill(settings, settings.pages.eventsIntro) || seoDescription,
      theme: null,
      image: settings.seo.ogImage,
      imageAlt: settings.brand.logoAlt,
      noindex: false,
    },
    {
      file: 'contact/index.html',
      path: '/contact',
      title: fill(settings, settings.pages.contactHeading) || UI.contact,
      description: fill(settings, settings.pages.contactBody) || seoDescription,
      theme: null,
      image: settings.seo.ogImage,
      imageAlt: settings.brand.logoAlt,
      noindex: false,
    },
    {
      file: '404.html',
      path: null,
      title: fill(settings, settings.pages.notFoundHeading),
      description: fill(settings, settings.pages.notFoundBody) || seoDescription,
      theme: 'kaal',
      image: settings.seo.ogImage,
      imageAlt: settings.brand.logoAlt,
      noindex: true,
    },
  ];
}

function absolute(siteUrl: string | null, path: string): string {
  return siteUrl ? `${siteUrl}${path}` : path;
}

/** schema.org TattooParlor. No street address unless the owner confirmed it. */
export function businessJsonLd(
  settings: SettingsDoc,
  siteUrl: string | null,
): Record<string, unknown> {
  const { contact, socials, brand } = settings;
  const a = contact.address;
  const showStreet = visibleAddress(settings) !== null;
  const sameAs = [
    safeHref(socials.instagram.url),
    ...socials.others.map((o) => safeHref(o.url)),
  ].filter((u): u is string => !!u && u.startsWith('https://'));
  const address: Record<string, string> = {
    '@type': 'PostalAddress',
    addressLocality: a.city || 'Bengaluru',
    addressRegion: a.state || 'Karnataka',
    addressCountry: 'IN',
  };
  if (showStreet) {
    const street = a.lines.filter(Boolean).join(', ');
    if (street) address.streetAddress = street;
    if (a.postalCode) address.postalCode = a.postalCode;
  }
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'TattooParlor',
    name: brand.name,
    description: summary(fill(settings, settings.seo.description), 300),
    telephone: contact.phone,
    address,
  };
  if (siteUrl) {
    ld.url = `${siteUrl}/`;
    ld.image = absolute(
      siteUrl,
      settings.seo.ogImage ? largestUrl(settings.seo.ogImage) : DEFAULT_OG_IMAGE.path,
    );
  }
  if (sameAs.length) ld.sameAs = sameAs;
  if (contact.email) ld.email = contact.email;
  if (contact.hoursShowOnSite) {
    const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    ld.openingHoursSpecification = contact.hours
      .map((h, i) => ({ h, day: dayNames[i] ?? DAYS[i] }))
      .filter(({ h }) => !h.closed)
      .map(({ h, day }) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: day,
        opens: h.open,
        closes: h.close,
      }));
  }
  return ld;
}

function headTags(
  meta: RouteMeta,
  settings: SettingsDoc,
  siteUrl: string | null,
  indexable: boolean,
): string {
  const title = meta.title
    ? settings.seo.titleTemplate.replace('%s', meta.title)
    : settings.seo.siteTitle;
  const description = summary(meta.description);
  const image = meta.image
    ? {
        url: largestUrl(meta.image),
        width: meta.image.width,
        height: meta.image.height,
        type: null,
      }
    : {
        url: DEFAULT_OG_IMAGE.path,
        width: DEFAULT_OG_IMAGE.width,
        height: DEFAULT_OG_IMAGE.height,
        type: DEFAULT_OG_IMAGE.type,
      };
  const e = escapeHtml;
  const tags: string[] = [
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(description)}" />`,
  ];
  if (!indexable || meta.noindex) tags.push('<meta name="robots" content="noindex, nofollow" />');
  if (siteUrl && meta.path)
    tags.push(`<link rel="canonical" href="${e(absolute(siteUrl, meta.path))}" />`);
  tags.push(
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${e(settings.brand.name)}" />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:title" content="${e(title)}" />`,
    `<meta property="og:description" content="${e(description)}" />`,
  );
  if (siteUrl && meta.path)
    tags.push(`<meta property="og:url" content="${e(absolute(siteUrl, meta.path))}" />`);
  tags.push(
    `<meta property="og:image" content="${e(absolute(siteUrl, image.url))}" />`,
    `<meta property="og:image:width" content="${image.width}" />`,
    `<meta property="og:image:height" content="${image.height}" />`,
  );
  if (image.type) tags.push(`<meta property="og:image:type" content="${image.type}" />`);
  if (meta.imageAlt) tags.push(`<meta property="og:image:alt" content="${e(meta.imageAlt)}" />`);
  tags.push(
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${e(title)}" />`,
    `<meta name="twitter:description" content="${e(description)}" />`,
    `<meta name="twitter:image" content="${e(absolute(siteUrl, image.url))}" />`,
    `<script type="application/ld+json">${jsonForScript(businessJsonLd(settings, siteUrl))}</script>`,
  );
  return tags.join('\n    ');
}

/** Plain-HTML fallback for visitors (and bots) without JavaScript: booking still works. */
function noscriptBlock(settings: SettingsDoc): string {
  const e = escapeHtml;
  const { contact } = settings;
  const wa = `https://wa.me/${contact.whatsappNumber.replace(/\D/g, '')}`;
  const instagram = safeHref(settings.socials.instagram.url);
  const intro = fill(settings, settings.home.hero.subheadline || settings.seo.description);
  const links = [
    `<li><a href="${e(wa)}">${e(UI.whatsapp)}</a></li>`,
    `<li><a href="tel:${e(contact.phone)}">${e(UI.call)} ${e(contact.phoneDisplay)}</a></li>`,
    ...(instagram ? [`<li><a href="${e(instagram)}">${e(UI.instagram)}</a></li>`] : []),
    ...CATEGORY_IDS.filter((id) => categoryOf(settings, id).visible).map(
      (id) =>
        `<li><a href="${CATEGORY_META[id].route}">${e(categoryOf(settings, id).name)}</a></li>`,
    ),
    `<li><a href="/events">${e(UI.events)}</a></li>`,
    `<li><a href="/contact">${e(UI.contact)}</a></li>`,
  ];
  return [
    '<noscript>',
    '<div style="max-width:40rem;margin:0 auto;padding:2rem 1rem;font-family:system-ui,sans-serif;line-height:1.6">',
    `<h1>${e(settings.brand.name)}</h1>`,
    intro ? `<p style="white-space:pre-line">${e(intro)}</p>` : '',
    `<p><a href="tel:${e(contact.phone)}">${e(contact.phoneDisplay)}</a></p>`,
    `<ul>${links.join('')}</ul>`,
    `<p>${e(settings.footer.disclaimer)}</p>`,
    '</div>',
    '</noscript>',
  ]
    .filter(Boolean)
    .join('\n');
}

function injectHead(html: string, tags: string): string {
  const start = html.indexOf(HEAD_START);
  if (start < 0) throw new Error(`index.html is missing the ${HEAD_START} marker`);
  const end = html.indexOf(HEAD_END, start);
  const stop = end >= 0 ? end + HEAD_END.length : start + HEAD_START.length;
  return `${html.slice(0, start)}${tags}${html.slice(stop)}`;
}

/** Render every route shell (keys are paths relative to the site root). */
export function renderRouteShells(opts: ShellOptions): Record<string, string> {
  const siteUrl = normalizeSiteUrl(opts.siteUrl);
  const { settings, indexable } = opts;
  if (!opts.indexHtml.includes(NOSCRIPT))
    throw new Error(`index.html is missing the ${NOSCRIPT} marker`);
  const noscript = noscriptBlock(settings);
  const out: Record<string, string> = {};
  for (const meta of routeMetas(settings)) {
    let html = injectHead(opts.indexHtml, headTags(meta, settings, siteUrl, indexable));
    html = html.replace(NOSCRIPT, noscript);
    if (meta.theme) {
      // boot.js reads data-force-theme first (404.html is served for any unknown path).
      html = html
        .replace(
          /<html([^>]*)>/,
          (_, attrs: string) => `<html${attrs} data-force-theme="${meta.theme}">`,
        )
        .replace(
          /<meta name="theme-color" content="[^"]*"/,
          `<meta name="theme-color" content="${CATEGORY_META[meta.theme].themeColor}"`,
        );
    }
    out[meta.file] = html;
  }
  return out;
}

/** robots.txt always; sitemap.xml only with a site URL (empty string otherwise: do not upload). */
export function renderSeoFiles(opts: { siteUrl: string | null; indexable: boolean }): {
  'robots.txt': string;
  'sitemap.xml': string;
} {
  const siteUrl = normalizeSiteUrl(opts.siteUrl);
  const robots = opts.indexable
    ? `User-agent: *\nAllow: /\n${siteUrl ? `\nSitemap: ${siteUrl}/sitemap.xml\n` : ''}`
    : 'User-agent: *\nDisallow: /\n';
  const sitemap = siteUrl
    ? [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...PUBLIC_ROUTES.map((r) => `  <url><loc>${escapeHtml(`${siteUrl}${r}`)}</loc></url>`),
        '</urlset>',
        '',
      ].join('\n')
    : '';
  return { 'robots.txt': robots, 'sitemap.xml': sitemap };
}
