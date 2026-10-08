/**
 * Category constants. IDs, routes, code prefixes, Devanagari names and colours are
 * fixed in code (they protect WCAG contrast, the font subset and design codes).
 * Display names, taglines, descriptions and cover images are editable in settings.json.
 */
export const CATEGORY_IDS = ['agni', 'chandra', 'kaal'] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface CategoryMeta {
  id: CategoryId;
  codePrefix: 'AG' | 'CH' | 'KL';
  devanagari: string;
  defaultName: string;
  defaultMeaning: string;
  route: `/${CategoryId}`;
  /** Page background for <meta name="theme-color">. */
  themeColor: string;
  /** Text-safe accent on the dark theme background (used for chips in admin too). */
  accent: string;
}

export const CATEGORY_META: Record<CategoryId, CategoryMeta> = {
  agni: {
    id: 'agni',
    codePrefix: 'AG',
    devanagari: 'अग्नि',
    defaultName: 'Agni',
    defaultMeaning: 'Fire',
    route: '/agni',
    themeColor: '#0F0805',
    accent: '#F7941D',
  },
  chandra: {
    id: 'chandra',
    codePrefix: 'CH',
    devanagari: 'चन्द्र',
    defaultName: 'Chandra',
    defaultMeaning: 'Moon',
    route: '/chandra',
    themeColor: '#0A0E1C',
    accent: '#D9E0F0',
  },
  kaal: {
    id: 'kaal',
    codePrefix: 'KL',
    devanagari: 'काल',
    defaultName: 'Kaal',
    defaultMeaning: 'Time',
    route: '/kaal',
    themeColor: '#060505',
    accent: '#EC5A70',
  },
};

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === 'string' && (CATEGORY_IDS as readonly string[]).includes(value);
}

/** Agni → Chandra → Kaal → Agni: "Today Agni. Tomorrow Chandra. Another day, Kaal." */
export function nextCategory(id: CategoryId): CategoryId {
  const i = CATEGORY_IDS.indexOf(id);
  return CATEGORY_IDS[(i + 1) % CATEGORY_IDS.length] as CategoryId;
}

/** Human design code, e.g. AG-007. Codes are never reused. */
export function designCode(category: CategoryId, n: number): string {
  return `${CATEGORY_META[category].codePrefix}-${String(n).padStart(3, '0')}`;
}

export function categoryFromCode(code: string): CategoryId | null {
  const prefix = code.slice(0, 2);
  const hit = CATEGORY_IDS.find((id) => CATEGORY_META[id].codePrefix === prefix);
  return hit ?? null;
}
