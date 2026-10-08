import { describe, expect, it } from 'vitest';
import { isSafeHref, safeHref } from '../src/index.ts';

describe('link safety', () => {
  it.each([
    ['https://www.instagram.com/thenameisyash/', true],
    ['/kaal', true],
    ['#faq', true],
    ['tel:+918921877347', true],
    ['mailto:hello@example.com', true],
    ['javascript:alert(1)', false],
    ['JaVaScRiPt:alert(1)', false],
    ['//evil.example.com', false],
    ['http://example.com', false],
    ['data:text/html,hi', false],
    ['https://exa mple.com', false],
    [' https://example.com', false],
    ['', false],
  ])('%s → %s', (href, ok) => {
    expect(isSafeHref(href)).toBe(ok);
  });

  it('safeHref returns null for unsafe links', () => {
    expect(safeHref('javascript:x')).toBeNull();
    expect(safeHref(undefined)).toBeNull();
  });
});
