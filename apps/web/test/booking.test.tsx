import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { DesignTile } from '@/components/DesignTile.tsx';
import { Lightbox } from '@/components/Lightbox.tsx';
import { designWhatsAppHref } from '@/lib/booking.ts';
import { UI } from '@/lib/ui.ts';
import { makeDesign, seedSettings } from './fixtures.ts';

function decodedText(href: string): string {
  const url = new URL(href);
  expect(url.origin).toBe('https://wa.me');
  return url.searchParams.get('text') ?? '';
}

describe('Book this design on WhatsApp', () => {
  it('fills the design template with brand, code, title, category and a deep link', () => {
    const settings = seedSettings();
    settings.contact.whatsappTemplates.design = '{brand}|{code}|{title}|{category}|{link}';
    const href = designWhatsAppHref(settings, makeDesign(), 'https://site.test');
    expect(href.startsWith(`https://wa.me/${settings.contact.whatsappNumber.slice(1)}?text=`)).toBe(
      true,
    );
    expect(decodedText(href)).toBe(
      `${settings.brand.name}|AG-012|Ember Spiral|Agni|https://site.test/agni?d=AG-012`,
    );
  });

  it('the lightbox button opens WhatsApp with the design pre-filled (current origin)', () => {
    const settings = seedSettings();
    settings.contact.whatsappTemplates.design = 'I want {code} ({title}) {link}';
    const designs = [
      makeDesign(),
      makeDesign({ id: 'd_design0002', code: 'AG-013', title: 'Second Flame' }),
    ];
    render(
      <MemoryRouter>
        <Lightbox
          settings={settings}
          designs={designs}
          index={1}
          onClose={() => {}}
          onGo={() => {}}
        />
      </MemoryRouter>,
    );
    const link = screen.getByText(UI.bookDesign).closest('a');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
    expect(decodedText(link?.getAttribute('href') ?? '')).toBe(
      `I want AG-013 (Second Flame) ${window.location.origin}/agni?d=AG-013`,
    );
  });

  it('a design tile links to its shareable ?d=CODE URL with known image size', () => {
    render(
      <MemoryRouter initialEntries={['/agni']}>
        <DesignTile design={makeDesign()} to="?d=AG-012" />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/agni?d=AG-012');
    const img = link.querySelector('img');
    expect(img?.getAttribute('width')).toBe('960');
    expect(img?.getAttribute('height')).toBe('1200');
    expect(img?.getAttribute('loading')).toBe('lazy');
  });
});
