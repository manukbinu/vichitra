import {
  CATEGORY_IDS,
  CATEGORY_META,
  applicationTimeText,
  fillCopy,
  longevityText,
  type Category,
  type CategoryId,
  type SettingsDoc,
} from '@vichitra/shared';

/** Token values for owner-written copy: {brand} {longevity} {applicationTime} {category}. */
export function copyValues(settings: SettingsDoc, category?: CategoryId) {
  return {
    brand: settings.brand.name,
    longevity: longevityText(settings.facts.longevity),
    applicationTime: applicationTimeText(settings.facts.applicationTime),
    category: category ? categoryName(settings, category) : '',
  };
}

/** Fill copy tokens; facts never leak as placeholders (shared falls back to owner text). */
export function fill(settings: SettingsDoc, text: string, category?: CategoryId): string {
  return fillCopy(text, copyValues(settings, category));
}

export function categoryOf(settings: SettingsDoc, id: CategoryId): Category {
  return (
    settings.categories.find((c) => c.id === id) ?? {
      id,
      name: CATEGORY_META[id].defaultName,
      meaning: CATEGORY_META[id].defaultMeaning,
      tagline: '',
      description: '',
      coverImage: null,
      coverAlt: '',
      order: CATEGORY_IDS.indexOf(id),
      visible: true,
    }
  );
}

export function categoryName(settings: SettingsDoc, id: CategoryId): string {
  return categoryOf(settings, id).name;
}

/** Visible categories in the owner's order (for nav, portals, footer). */
export function visibleCategories(settings: SettingsDoc): Category[] {
  return settings.categories.filter((c) => c.visible).sort((a, b) => a.order - b.order);
}

/** Brand-message lines rotated so the active skin's line comes first. */
/**
 * Keep the sentence frames in place ("Today, …", "Tomorrow, …", "Another day, …") and
 * rotate the category names so the first line always names the active skin. Falls back to
 * the lines as written when a line doesn't contain its own category name.
 */
export function orderedLines(
  lines: SettingsDoc['home']['brandMessage']['lines'],
  active: CategoryId,
  nameOf: (id: CategoryId) => string = (id) => id,
) {
  const start = lines.findIndex((l) => l.category === active);
  if (start <= 0) return [...lines];
  const frames = lines.map((l) => splitAround(l.text, nameOf(l.category)));
  if (frames.some((f) => !f)) return [...lines];
  return lines.map((_, i) => {
    const category = lines[(start + i) % lines.length]!.category;
    const [before, , after] = frames[i]!;
    return { category, text: `${before}${nameOf(category)}${after}` };
  });
}

/** Split a line around a word (e.g. the category name) so it can be emphasised. */
export function splitAround(text: string, word: string): [string, string, string] | null {
  if (!word) return null;
  const i = text.toLowerCase().indexOf(word.toLowerCase());
  return i < 0
    ? null
    : [text.slice(0, i), text.slice(i, i + word.length), text.slice(i + word.length)];
}
