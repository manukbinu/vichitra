import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { findPermanenceWording } from '@vichitra/shared';
import { Visit } from '@/components/Visit.tsx';
import { UI } from '@/lib/ui.ts';
import { renderRouteShells, renderSeoFiles } from '../scripts/shells.ts';
import { seedSettings } from './fixtures.ts';

const INDEX_HTML = readFileSync(resolve(import.meta.dirname, '../index.html'), 'utf8');
const SHELL_KEYS = [
  'index.html',
  'agni/index.html',
  'chandra/index.html',
  'kaal/index.html',
  'events/index.html',
  'contact/index.html',
  '404.html',
];

function shells(
  overrides: { siteUrl?: string | null; indexable?: boolean } = {},
  settings = seedSettings(),
) {
  return renderRouteShells({
    indexHtml: INDEX_HTML,
    settings,
    siteUrl: overrides.siteUrl ?? null,
    indexable: overrides.indexable ?? false,
  });
}

function jsonLd(html: string): Record<string, unknown> {
  const m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  expect(m).not.toBeNull();
  return JSON.parse(m?.[1] ?? '{}') as Record<string, unknown>;
}

const visibleText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ');

describe('route shells', () => {
  it('renders every route with its own title and description', () => {
    const settings = seedSettings();
    const out = shells({}, settings);
    expect(Object.keys(out).sort()).toEqual([...SHELL_KEYS].sort());
    expect(out['index.html']).toContain(
      `<title>${settings.seo.siteTitle.replace(/&/g, '&amp;')}</title>`,
    );
    const agni = settings.categories.find((c) => c.id === 'agni')?.name ?? '';
    expect(out['agni/index.html']).toContain(
      `<title>${settings.seo.titleTemplate.replace('%s', agni)}</title>`,
    );
    for (const html of Object.values(out)) {
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html).not.toContain('<!--vi:head-->');
      expect(html).not.toContain('<!--vi:noscript-->');
      expect(html).toContain('<noscript>');
      expect(html).toContain(settings.contact.phoneDisplay);
      expect(html).toContain('og:image" content="/og-default.png"');
    }
    expect(out['404.html']).toContain('data-force-theme="kaal"');
    expect(out['kaal/index.html']).toContain('content="#060505"');
  });

  it('is noindex without a canonical when not indexable / no site URL', () => {
    const out = shells();
    for (const html of Object.values(out)) {
      expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
      expect(html).not.toContain('rel="canonical"');
    }
  });

  it('adds canonical + absolute OG URLs with a site URL; 404 stays noindex', () => {
    const out = shells({ siteUrl: 'https://example.test/', indexable: true });
    expect(out['agni/index.html']).toContain(
      '<link rel="canonical" href="https://example.test/agni" />',
    );
    expect(out['index.html']).toContain('og:image" content="https://example.test/og-default.png"');
    expect(out['index.html']).not.toContain('name="robots"');
    expect(out['404.html']).toContain('name="robots" content="noindex');
    expect(out['404.html']).not.toContain('rel="canonical"');
  });

  it('HTML-escapes admin text and escapes "<" inside JSON-LD', () => {
    const settings = seedSettings();
    settings.brand.name = 'Ink </script><script>alert(1)</script> & Co';
    settings.seo.siteTitle = '"Quoted" <b>title</b>';
    const html = shells({}, settings)['index.html'] ?? '';
    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('<title>&quot;Quoted&quot; &lt;b&gt;title&lt;/b&gt;</title>');
    const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(raw).not.toContain('<');
    expect(raw).toContain('\\u003c/script\\u003e');
    expect(jsonLd(html).name).toBe(settings.brand.name);
  });

  it('JSON-LD is a TattooParlor in Bengaluru with Instagram, and no street address while hidden', () => {
    const settings = seedSettings();
    settings.contact.address = {
      ...settings.contact.address,
      lines: ['12 Secret Lane'],
      postalCode: '560001',
      showOnSite: false,
    };
    const ld = jsonLd(shells({}, settings)['index.html'] ?? '');
    expect(ld['@type']).toBe('TattooParlor');
    expect(ld.telephone).toBe(settings.contact.phone);
    expect(ld.sameAs).toContain(settings.socials.instagram.url);
    expect(ld.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Bengaluru',
      addressRegion: 'Karnataka',
      addressCountry: 'IN',
    });
    expect(JSON.stringify(shells({}, settings))).not.toContain('Secret Lane');

    settings.contact.address.showOnSite = true;
    const shown = jsonLd(shells({}, settings)['index.html'] ?? '');
    expect(shown.address).toMatchObject({ streetAddress: '12 Secret Lane', postalCode: '560001' });
  });

  it('never implies permanence in any shell', () => {
    for (const [name, html] of Object.entries(
      shells({ siteUrl: 'https://example.test', indexable: true }),
    )) {
      expect(findPermanenceWording(visibleText(html)), name).toEqual([]);
      expect(findPermanenceWording(html), name).toEqual([]);
    }
  });
});

describe('robots.txt / sitemap.xml', () => {
  it('blocks everything when not indexable and has no sitemap without a site URL', () => {
    const files = renderSeoFiles({ siteUrl: null, indexable: false });
    expect(files['robots.txt']).toContain('Disallow: /');
    expect(files['sitemap.xml']).toBe('');
  });

  it('lists public routes when indexable with a site URL', () => {
    const files = renderSeoFiles({ siteUrl: 'https://example.test', indexable: true });
    expect(files['robots.txt']).not.toContain('Disallow');
    expect(files['robots.txt']).toContain('Sitemap: https://example.test/sitemap.xml');
    expect(files['sitemap.xml']).toContain('<loc>https://example.test/agni</loc>');
    expect(files['sitemap.xml']).toContain('<loc>https://example.test/</loc>');
  });
});

describe('<Visit> address visibility', () => {
  it('hides the address, hours and map until the owner confirms them', () => {
    const settings = seedSettings();
    settings.contact.address = {
      ...settings.contact.address,
      lines: ['12 Secret Lane'],
      showOnSite: false,
    };
    settings.contact.hoursShowOnSite = false;
    const { unmount } = render(<Visit settings={settings} />);
    expect(screen.queryByText('12 Secret Lane')).toBeNull();
    expect(screen.queryByText(UI.address)).toBeNull();
    expect(screen.queryByText(UI.hours)).toBeNull();
    expect(screen.queryByText(UI.openInMaps)).toBeNull();
    unmount();

    settings.contact.address.showOnSite = true;
    settings.contact.mapEmbedUrl = 'https://evil.example/maps/embed?x';
    render(<Visit settings={settings} />);
    expect(screen.getByText('12 Secret Lane')).toBeInTheDocument();
    // Not a google.com/maps/embed URL → no "Show map" iframe button, only the outbound link.
    expect(screen.queryByText(UI.showMap)).toBeNull();
    expect(screen.getByText(UI.openInMaps).closest('a')?.getAttribute('href')).toMatch(
      /^https:\/\/www\.google\.com\/maps\/search\//,
    );
  });
});
