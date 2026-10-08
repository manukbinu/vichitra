import type { Design, GalleryDoc, SettingsDoc } from '@vichitra/shared';
import { visibleCategories } from '@/lib/copy.ts';

/** Featured designs across all three skins (from the lazily loaded gallery). */
export function featuredDesigns(gallery: GalleryDoc | null, settings: SettingsDoc): Design[] {
  if (!gallery) return [];
  const visible = new Set(visibleCategories(settings).map((c) => c.id));
  return gallery.designs
    .filter((d) => d.published && d.featured && visible.has(d.category))
    .sort((a, b) => a.order - b.order)
    .slice(0, 12);
}
