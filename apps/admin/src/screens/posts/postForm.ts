import { z } from 'zod';
import {
  CTA_KINDS,
  fromIstLocalInput,
  ImageAsset,
  OptHttpsUrl,
  OptSafeLink,
  PostType,
  reqText,
  text,
  toIstLocalInput,
  type Post,
} from '@vichitra/shared';

/**
 * The post editor works with flat, string-based form values (datetime-local inputs in
 * India time, venue fields, coupon as text) and converts to/from the stored Post.
 * Stored times are ISO strings with +05:30.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Stored ISO → input value. All-day posts use <input type="date"> (YYYY-MM-DD). */
export function toFormDate(iso: string | null | undefined, dateOnly: boolean): string {
  const local = toIstLocalInput(iso);
  return dateOnly ? local.slice(0, 10) : local;
}

/** Input value → stored ISO (+05:30), '' → null. A date alone means 00:00 India time. */
export function fromFormDate(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (DATE_ONLY.test(v)) return `${v}T00:00:00+05:30`;
  return fromIstLocalInput(v);
}

const dateField = z
  .string()
  .trim()
  .refine((v) => v === '' || fromFormDate(v) !== null, 'Choose a date and time');

export const PostForm = z
  .object({
    type: PostType,
    title: reqText(100),
    summary: text(200),
    body: text(3000),
    image: ImageAsset.nullable(),
    imageAlt: text(160),
    publishAt: dateField,
    startAt: dateField,
    endAt: dateField,
    allDay: z.boolean(),
    venueName: text(80),
    venueAddress: text(200),
    venueMapsUrl: OptHttpsUrl,
    couponCode: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === '' || /^[A-Z0-9-]{3,20}$/.test(v), '3–20 letters, digits or dashes'),
    discountLabel: text(30),
    terms: text(500),
    ctaKind: z.enum(CTA_KINDS),
    ctaLabel: text(30),
    ctaHref: OptSafeLink,
    showInAnnouncementBar: z.boolean(),
    pinned: z.boolean(),
    published: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const start = fromFormDate(v.startAt);
    const end = fromFormDate(v.endAt);
    if (v.type === 'event' && !start)
      ctx.addIssue({ code: 'custom', path: ['startAt'], message: 'Events need a start date' });
    if (start && end && Date.parse(end) < Date.parse(start))
      ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'End must be after start' });
    if (v.ctaKind === 'link' && !v.ctaHref)
      ctx.addIssue({ code: 'custom', path: ['ctaHref'], message: 'Add a link' });
    if (v.ctaKind !== 'none' && !v.ctaLabel.trim())
      ctx.addIssue({ code: 'custom', path: ['ctaLabel'], message: 'Add the button text' });
    if (v.image && !v.imageAlt.trim())
      ctx.addIssue({
        code: 'custom',
        path: ['imageAlt'],
        message: 'Describe the image for blind visitors',
      });
  });

export type PostFormValues = z.input<typeof PostForm>;
export type PostFormOutput = z.output<typeof PostForm>;

export const DEFAULT_CTA_LABEL: Record<(typeof CTA_KINDS)[number], string> = {
  whatsapp: 'Ask on WhatsApp',
  call: 'Call us',
  link: 'Find out more',
  none: '',
};

export function postToForm(post: Post): PostFormValues {
  return {
    type: post.type,
    title: post.title,
    summary: post.summary,
    body: post.body,
    image: post.image,
    imageAlt: post.imageAlt,
    publishAt: toFormDate(post.publishAt, false),
    startAt: toFormDate(post.startAt, post.allDay),
    endAt: toFormDate(post.endAt, post.allDay),
    allDay: post.allDay,
    venueName: post.venue?.name ?? '',
    venueAddress: post.venue?.address ?? '',
    venueMapsUrl: post.venue?.mapsUrl ?? '',
    couponCode: post.couponCode ?? '',
    discountLabel: post.discountLabel,
    terms: post.terms,
    ctaKind: post.cta.kind,
    ctaLabel: post.cta.label,
    ctaHref: post.cta.href,
    showInAnnouncementBar: post.showInAnnouncementBar,
    pinned: post.pinned,
    published: post.published,
  };
}

/** Form → stored post fields (id/createdAt come from the existing post or a new one). */
export function formToPost(
  values: PostFormOutput,
  meta: { id: string; createdAt: string; updatedAt: string },
): Post {
  const venue =
    values.venueName || values.venueAddress || values.venueMapsUrl
      ? { name: values.venueName, address: values.venueAddress, mapsUrl: values.venueMapsUrl }
      : null;
  return {
    id: meta.id,
    type: values.type,
    title: values.title,
    summary: values.summary,
    body: values.body,
    image: values.image,
    imageAlt: values.image ? values.imageAlt : '',
    publishAt: fromFormDate(values.publishAt),
    startAt: fromFormDate(values.startAt),
    endAt: fromFormDate(values.endAt),
    allDay: values.allDay,
    venue,
    couponCode: values.couponCode || null,
    discountLabel: values.discountLabel,
    terms: values.terms,
    cta: {
      kind: values.ctaKind,
      label: values.ctaKind === 'none' ? '' : values.ctaLabel,
      href: values.ctaKind === 'link' ? values.ctaHref : '',
    },
    showInAnnouncementBar: values.showInAnnouncementBar,
    pinned: values.pinned,
    published: values.published,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
}

/** Switching "All day" converts the date fields between date and date-time inputs. */
export function convertForAllDay(value: string, allDay: boolean): string {
  if (!value) return '';
  if (allDay) return value.slice(0, 10);
  return DATE_ONLY.test(value) ? `${value}T00:00` : value;
}

export function newPostValues(type: PostFormValues['type']): PostFormValues {
  return {
    type,
    title: '',
    summary: '',
    body: '',
    image: null,
    imageAlt: '',
    publishAt: '',
    startAt: '',
    endAt: '',
    allDay: type !== 'event',
    venueName: '',
    venueAddress: '',
    venueMapsUrl: '',
    couponCode: '',
    discountLabel: '',
    terms: '',
    ctaKind: 'whatsapp',
    ctaLabel: type === 'event' ? 'Book on WhatsApp' : DEFAULT_CTA_LABEL.whatsapp,
    ctaHref: '',
    showInAnnouncementBar: false,
    pinned: false,
    published: false,
  };
}
