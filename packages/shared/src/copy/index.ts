import type { Facts } from '../schema/settings.ts';

/**
 * Vichitra Ink does TEMPORARY tattoos only. This guard flags wording that implies
 * permanence. Admin: soft warning while typing. Tests: hard failure over seeds and
 * rendered HTML shells. Negated phrases ("not permanent", "nothing permanent",
 * "non-permanent") are fine.
 */
const PERMANENCE_PATTERNS: RegExp[] = [
  /\bpermanent(ly)?\b/gi,
  /\bforever\b/gi,
  /\blife-?time\b/gi,
  /\bfor life\b/gi,
  /\bnever fades?\b/gi,
  /\bwon[’']?t fade\b/gi,
  /\bdoes not fade\b/gi,
  /\bdoesn[’']?t fade\b/gi,
  /\bink for life\b/gi,
];

const NEGATION =
  /\b(not|no|never|nothing|non|don[’']?t|doesn[’']?t|isn[’']?t|aren[’']?t|without|zero)\b[\s-]*(\w+[\s-]+){0,2}$/i;

export interface PermanenceHit {
  phrase: string;
  index: number;
}

export function findPermanenceWording(text: string): PermanenceHit[] {
  const hits: PermanenceHit[] = [];
  for (const pattern of PERMANENCE_PATTERNS) {
    pattern.lastIndex = 0;
    for (const m of text.matchAll(pattern)) {
      const index = m.index ?? 0;
      const before = text.slice(Math.max(0, index - 40), index);
      if (/non-$/i.test(before) || NEGATION.test(before)) continue;
      hits.push({ phrase: m[0], index });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

export const PERMANENCE_WARNING =
  'Vichitra Ink does temporary tattoos only — please check this wording.';

/** "Lasts 5–7 days" when both numbers are known, otherwise the owner's fallback text. */
export function longevityText(l: Facts['longevity']): string {
  if (l.minDays && l.maxDays)
    return l.minDays === l.maxDays
      ? `Lasts about ${l.minDays} days`
      : `Lasts ${l.minDays}–${l.maxDays} days`;
  return l.fallback;
}

/** "Takes 20–30 minutes" when both numbers are known, otherwise the fallback text. */
export function applicationTimeText(t: Facts['applicationTime']): string {
  if (t.minMinutes && t.maxMinutes)
    return t.minMinutes === t.maxMinutes
      ? `Takes about ${t.minMinutes} minutes`
      : `Takes ${t.minMinutes}–${t.maxMinutes} minutes`;
  return t.fallback;
}

/** Replace {longevity} / {applicationTime} / {brand} tokens in editable copy. */
export function fillCopy(
  text: string,
  values: { brand?: string; longevity?: string; applicationTime?: string; category?: string },
): string {
  return text.replace(
    /\{(brand|longevity|applicationTime|category)\}/g,
    (_, k: keyof typeof values) => values[k] ?? '',
  );
}
