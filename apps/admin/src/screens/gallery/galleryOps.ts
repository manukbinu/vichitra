import type { Draft } from 'immer';
import {
  designCode,
  Tag,
  type CategoryId,
  type Design,
  type GalleryDoc,
  type ImageAsset,
} from '@vichitra/shared';

/**
 * Gallery changes as immer recipes. They always read counters/orders from the draft
 * (never from a captured copy), so the doc writer can safely re-apply them on top of a
 * newer version after a concurrent edit.
 */

export type GalleryFilter = 'all' | 'published' | 'hidden' | 'featured';

export interface NewDesignInput {
  id: string;
  asset: ImageAsset;
  /** From the file name when readable; otherwise a "{Category} design" default. */
  title: string | null;
}

export function defaultAlt(categoryName: string, code: string, title: string): string {
  return `${categoryName} temporary tattoo design ${code}: ${title}`.slice(0, 160);
}

/** Designs of one category in display order (order, then newest first). */
export function categoryDesigns<
  D extends Pick<Design, 'category' | 'order' | 'createdAt' | 'code'>,
>(designs: readonly D[], category: CategoryId): D[] {
  return designs
    .filter((d) => d.category === category)
    .sort(
      (a, b) =>
        a.order - b.order || b.createdAt.localeCompare(a.createdAt) || a.code.localeCompare(b.code),
    );
}

export function filterDesigns<
  D extends Pick<Design, 'published' | 'featured' | 'code' | 'title' | 'tags'>,
>(designs: readonly D[], filter: GalleryFilter, search: string): D[] {
  const q = search.trim().toLowerCase();
  return designs.filter((d) => {
    if (filter === 'published' && !d.published) return false;
    if (filter === 'hidden' && d.published) return false;
    if (filter === 'featured' && !d.featured) return false;
    if (!q) return true;
    return (
      d.code.toLowerCase().includes(q) ||
      d.title.toLowerCase().includes(q) ||
      d.tags.some((t) => t.includes(q))
    );
  });
}

/** Add a batch of uploads in ONE change: codes come from the category counter, newest first. */
export function addDesigns(
  draft: Draft<GalleryDoc>,
  category: CategoryId,
  categoryName: string,
  uploads: readonly NewDesignInput[],
  options: { published: boolean; now: string },
): void {
  const fresh = uploads.filter((u) => !draft.designs.some((d) => d.id === u.id));
  if (!fresh.length) return;
  for (const d of draft.designs) if (d.category === category) d.order += fresh.length;
  fresh.forEach((u, i) => {
    draft.counters[category] += 1;
    const code = designCode(category, draft.counters[category]);
    const title = (u.title ?? `${categoryName} design`).slice(0, 80);
    draft.designs.push({
      id: u.id,
      code,
      category,
      title,
      description: '',
      image: u.asset as Draft<ImageAsset>,
      alt: defaultAlt(categoryName, code, title),
      tags: [],
      note: '',
      featured: false,
      published: options.published,
      order: i,
      createdAt: options.now,
      updatedAt: options.now,
    });
  });
}

/** Set the display order of a category from an ordered id list. */
export function reorderDesigns(
  draft: Draft<GalleryDoc>,
  category: CategoryId,
  orderedIds: readonly string[],
): void {
  const position = new Map(orderedIds.map((id, i) => [id, i]));
  const rest = categoryDesigns(draft.designs, category).filter((d) => !position.has(d.id));
  for (const d of draft.designs) {
    const p = position.get(d.id);
    if (p !== undefined && d.category === category) d.order = p;
  }
  rest.forEach((d, i) => {
    d.order = orderedIds.length + i;
  });
}

export function updateDesigns(
  draft: Draft<GalleryDoc>,
  ids: readonly string[],
  patch: Partial<Pick<Design, 'published' | 'featured'>>,
  now: string,
): void {
  for (const d of draft.designs) {
    if (!ids.includes(d.id)) continue;
    Object.assign(d, patch);
    d.updatedAt = now;
  }
}

export function removeDesigns(draft: Draft<GalleryDoc>, ids: readonly string[]): void {
  draft.designs = draft.designs.filter((d) => !ids.includes(d.id));
}

/** Undo a delete: put the removed designs back (codes are never reused, so they're still free). */
export function restoreDesigns(draft: Draft<GalleryDoc>, removed: readonly Design[]): void {
  for (const d of removed) {
    if (draft.designs.some((x) => x.id === d.id)) continue;
    draft.designs.push(structuredClone(d) as Draft<Design>);
  }
}

/** "Flame, bold , Fine line" → ['flame', 'bold', 'fine line'] (deduplicated). */
export function parseTags(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,\n]/)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export function tagProblem(tags: readonly string[]): string | null {
  if (tags.length > 12) return 'Use up to 12 tags.';
  const bad = tags.find((t) => !Tag.safeParse(t).success);
  return bad ? `“${bad}” is too long (24 characters max).` : null;
}
