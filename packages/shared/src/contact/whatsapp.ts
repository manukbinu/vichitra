/**
 * Booking links. The only booking channels are WhatsApp and phone calls.
 * Phone numbers are stored in E.164 (+918921877347).
 */

export function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, '');
}

/** https://wa.me/918921877347?text=… (message URL-encoded, newlines kept). */
export function waLink(phone: string, message?: string): string {
  const base = `https://wa.me/${digitsOnly(phone)}`;
  return message && message.trim() ? `${base}?text=${encodeURIComponent(message.trim())}` : base;
}

/** tel:+918921877347 */
export function telLink(phone: string): string {
  return `tel:+${digitsOnly(phone)}`;
}

/** +918921877347 → "+91 89218 77347" (Indian mobile grouping; other numbers left as-is). */
export function formatPhoneDisplay(e164: string): string {
  const d = digitsOnly(e164);
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return e164;
}

export const TEMPLATE_TOKENS = ['brand', 'code', 'title', 'category', 'link', 'date'] as const;
export type TemplateToken = (typeof TEMPLATE_TOKENS)[number];
export type TemplateValues = Partial<Record<TemplateToken, string>>;

/**
 * Fill a WhatsApp message template. Known tokens are replaced; unknown or empty tokens
 * are removed, and the whitespace / empty brackets they leave behind are tidied.
 */
export function fillTemplate(template: string, values: TemplateValues): string {
  return template
    .replace(/\{(\w+)\}/g, (_, key: string) =>
      (TEMPLATE_TOKENS as readonly string[]).includes(key)
        ? (values[key as TemplateToken] ?? '')
        : '',
    )
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([.,!?)])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
