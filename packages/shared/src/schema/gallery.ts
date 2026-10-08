import { z } from 'zod';
import { CATEGORY_IDS, categoryFromCode } from '../categories.ts';
import { ImageAsset } from './image.ts';
import { CategoryIdSchema, DocMeta, Id, IsoDateTime, reqText, text } from './primitives.ts';

/** content/gallery.json — every design across Agni / Chandra / Kaal. */

export const DesignCode = z.string().regex(/^(AG|CH|KL)-\d{3,4}$/, 'Invalid design code');
export const Tag = z.string().trim().toLowerCase().min(1).max(24);

export const Design = z
  .object({
    id: Id,
    /** Human code customers quote on WhatsApp, e.g. AG-012. Never reused. */
    code: DesignCode,
    category: CategoryIdSchema,
    title: reqText(80),
    description: text(500).default(''),
    image: ImageAsset,
    alt: reqText(160),
    tags: z.array(Tag).max(12).default([]),
    /** Free text, e.g. "Best on forearm · about 10 cm". */
    note: text(120).default(''),
    featured: z.boolean().default(false),
    published: z.boolean().default(true),
    order: z.int().min(0),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .refine((d) => categoryFromCode(d.code) === d.category, {
    message: 'Code prefix does not match category',
    path: ['code'],
  });

export type Design = z.infer<typeof Design>;
export type DesignInput = z.input<typeof Design>;

export const MAX_DESIGNS = 800;
export const WARN_DESIGNS = 500;

const counter = z.int().min(0).max(9999);

export const GalleryDoc = z
  .object({
    schemaVersion: z.literal(1),
    ...DocMeta,
    /** Next code number = ++counters[category]. */
    counters: z.object({ agni: counter, chandra: counter, kaal: counter }),
    designs: z.array(Design).max(MAX_DESIGNS),
  })
  .superRefine((doc, ctx) => {
    const ids = new Set<string>();
    const codes = new Set<string>();
    for (const [i, d] of doc.designs.entries()) {
      if (ids.has(d.id))
        ctx.addIssue({ code: 'custom', message: 'Duplicate id', path: ['designs', i, 'id'] });
      if (codes.has(d.code))
        ctx.addIssue({ code: 'custom', message: 'Duplicate code', path: ['designs', i, 'code'] });
      ids.add(d.id);
      codes.add(d.code);
      const n = Number(d.code.split('-')[1]);
      if (n > doc.counters[d.category])
        ctx.addIssue({
          code: 'custom',
          message: 'Counter behind code',
          path: ['counters', d.category],
        });
    }
  });

export type GalleryDoc = z.infer<typeof GalleryDoc>;
export type GalleryDocInput = z.input<typeof GalleryDoc>;

export function emptyCounters(): GalleryDoc['counters'] {
  return Object.fromEntries(CATEGORY_IDS.map((c) => [c, 0])) as GalleryDoc['counters'];
}
