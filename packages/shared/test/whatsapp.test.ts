import { describe, expect, it } from 'vitest';
import { fillTemplate, formatPhoneDisplay, telLink, waLink } from '../src/index.ts';

describe('whatsapp + tel links', () => {
  it('builds wa.me links from display or E.164 numbers', () => {
    expect(waLink('+91 89218 77347')).toBe('https://wa.me/918921877347');
    expect(waLink('+918921877347', 'Hi!')).toBe('https://wa.me/918921877347?text=Hi!');
  });

  it('encodes newlines, quotes, Hindi and Kannada', () => {
    const msg = 'Hi "Vichitra"!\nनमस्ते ನಮಸ್ಕಾರ & more';
    const url = waLink('+918921877347', msg);
    expect(url).toBe(`https://wa.me/918921877347?text=${encodeURIComponent(msg)}`);
    expect(decodeURIComponent(url.split('text=')[1]!)).toBe(msg);
  });

  it('builds tel links and display format', () => {
    expect(telLink('+91 89218 77347')).toBe('tel:+918921877347');
    expect(formatPhoneDisplay('+918921877347')).toBe('+91 89218 77347');
    expect(formatPhoneDisplay('+14155550100')).toBe('+14155550100');
  });

  it('fills templates and removes unknown or empty tokens', () => {
    const tpl =
      "Hi {brand}! I'd like to book design {code} – {title} ({category}).\n{link}\nPreferred date: {nope}";
    expect(
      fillTemplate(tpl, {
        brand: 'Vichitra Ink',
        code: 'AG-001',
        title: 'Rising Flame',
        category: 'Agni',
        link: 'https://x.example/agni?d=AG-001',
      }),
    ).toBe(
      "Hi Vichitra Ink! I'd like to book design AG-001 – Rising Flame (Agni).\nhttps://x.example/agni?d=AG-001\nPreferred date:",
    );
    expect(fillTemplate('Book {title} ({category}) now', { title: 'X' })).toBe('Book X now');
  });
});
