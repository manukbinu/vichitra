import { z } from 'zod';
import { ImageAsset } from './image.ts';
import { DocMeta, Id, IsoDateTime, OptHttpsUrl, OptSafeLink, reqText, text } from './primitives.ts';

/** content/posts.json — events, announcements, offers and discounts. */

export const POST_TYPES = ['event', 'announcement', 'offer', 'discount'] as const;
export const PostType = z.enum(POST_TYPES);
export type PostType = z.infer<typeof PostType>;

export const CTA_KINDS = ['whatsapp', 'call', 'link', 'none'] as const;

export const Cta = z
  .object({
    kind: z.enum(CTA_KINDS),
    label: text(30),
    href: OptSafeLink.default(''),
  })
  .refine((c) => c.kind !== 'link' || c.href !== '', { message: 'Add a link', path: ['href'] });

export const Venue = z.object({
  name: text(80),
  address: text(200),
  mapsUrl: OptHttpsUrl.default(''),
});

export const Post = z
  .object({
    id: Id,
    type: PostType,
    title: reqText(100),
    summary: text(200).default(''),
    /** Plain text; line breaks are kept. No markdown, no HTML. */
    body: text(3000).default(''),
    image: ImageAsset.nullable().default(null),
    imageAlt: text(160).default(''),
    /** Hidden on the site before this time ("Scheduled"). */
    publishAt: IsoDateTime.nullable().default(null),
    /** Event start / offer valid from ("Upcoming" before this). */
    startAt: IsoDateTime.nullable().default(null),
    /** Auto-hidden after this ("Expired"). With allDay, the whole IST day counts. */
    endAt: IsoDateTime.nullable().default(null),
    allDay: z.boolean().default(false),
    venue: Venue.nullable().default(null),
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,20}$/, '3–20 letters, digits or dashes')
      .nullable()
      .default(null),
    discountLabel: text(30).default(''),
    terms: text(500).default(''),
    cta: Cta.default({ kind: 'whatsapp', label: 'Ask on WhatsApp', href: '' }),
    showInAnnouncementBar: z.boolean().default(false),
    pinned: z.boolean().default(false),
    published: z.boolean().default(false),
    createdAt: IsoDateTime,
    updatedAt: IsoDateTime,
  })
  .superRefine((p, ctx) => {
    if (p.startAt && p.endAt && Date.parse(p.endAt) < Date.parse(p.startAt))
      ctx.addIssue({ code: 'custom', message: 'End must be after start', path: ['endAt'] });
    if (p.type === 'event' && !p.startAt)
      ctx.addIssue({ code: 'custom', message: 'Events need a start date', path: ['startAt'] });
  });

export type Post = z.infer<typeof Post>;
export type PostInput = z.input<typeof Post>;

export const MAX_POSTS = 150;

export const PostsDoc = z
  .object({
    schemaVersion: z.literal(1),
    ...DocMeta,
    posts: z.array(Post).max(MAX_POSTS),
  })
  .refine((d) => new Set(d.posts.map((p) => p.id)).size === d.posts.length, 'Duplicate post id');

export type PostsDoc = z.infer<typeof PostsDoc>;
export type PostsDocInput = z.input<typeof PostsDoc>;
