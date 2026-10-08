import { z } from 'zod';
import { CATEGORY_IDS } from '../categories.ts';
import { isHttpsUrl, isMapEmbedUrl, isSafeHref } from '../links.ts';

/** Optional text with a max length (trimmed). */
export const text = (max: number) => z.string().trim().max(max);
/** Required text with a max length (trimmed). */
export const reqText = (max: number) => z.string().trim().min(1, 'Required').max(max);

/** Generated ids: d_… designs, p_… posts, f_… FAQ. */
export const Id = z.string().regex(/^[a-z]_[A-Za-z0-9_-]{6,24}$/, 'Invalid id');

/** ISO date-time WITH offset. The admin always writes IST (+05:30). */
export const IsoDateTime = z.iso.datetime({ offset: true });

export const HexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a colour like #E8402A');

export const PhoneE164 = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +918921877347');

export const HttpsUrl = z.string().trim().refine(isHttpsUrl, 'Must be an https:// link');
export const OptHttpsUrl = z.union([HttpsUrl, z.literal('')]);

/** Links a CTA button may point to: https, /page, #anchor, tel:, mailto:. */
export const SafeLink = z.string().trim().refine(isSafeHref, 'Unsupported link');
export const OptSafeLink = z.union([SafeLink, z.literal('')]);

export const MapEmbedUrl = z.union([
  z.string().trim().refine(isMapEmbedUrl, 'Paste the https://www.google.com/maps/embed?… link'),
  z.literal(''),
]);

export const HHmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');

export const CategoryIdSchema = z.enum(CATEGORY_IDS);

export const DocMeta = {
  updatedAt: IsoDateTime,
  updatedBy: text(120),
};
