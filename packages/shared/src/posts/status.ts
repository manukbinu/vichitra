import type { Post } from '../schema/posts.ts';
import { endOfIstDayMs } from '../time/ist.ts';

/**
 * Post lifecycle, evaluated in the visitor's browser at render time (no cron, no server):
 *   draft      not published
 *   scheduled  published, before publishAt (hidden on site)
 *   upcoming   visible, before startAt
 *   live       visible now
 *   expired    after endAt (hidden on site, shown under "Past")
 * Caveat: uses the device clock; scheduled posts are in the public JSON (not secret).
 */
export type PostStatus = 'draft' | 'scheduled' | 'upcoming' | 'live' | 'expired';

type StatusFields = Pick<Post, 'published' | 'publishAt' | 'startAt' | 'endAt' | 'allDay' | 'type'>;

/** Epoch ms after which the post is expired, or null if it never expires. */
export function effectiveEndMs(post: StatusFields): number | null {
  if (post.endAt) return post.allDay ? endOfIstDayMs(post.endAt) : Date.parse(post.endAt);
  // An event without an end date ends with its start day.
  if (post.type === 'event' && post.startAt) return endOfIstDayMs(post.startAt);
  return null;
}

export function getPostStatus(post: StatusFields, now: Date = new Date()): PostStatus {
  if (!post.published) return 'draft';
  const t = now.getTime();
  if (post.publishAt && t < Date.parse(post.publishAt)) return 'scheduled';
  const end = effectiveEndMs(post);
  if (end !== null && t > end) return 'expired';
  if (post.startAt && t < Date.parse(post.startAt)) return 'upcoming';
  return 'live';
}

export function isVisibleOnSite(post: StatusFields, now: Date = new Date()): boolean {
  const s = getPostStatus(post, now);
  return s === 'live' || s === 'upcoming';
}

const time = (iso: string | null) => (iso ? Date.parse(iso) : Number.NaN);

/** Live first, then upcoming (soonest first); pinned before everything; newest within ties. */
export function selectSitePosts<P extends Post>(posts: readonly P[], now: Date = new Date()): P[] {
  const rank = (p: P) => (getPostStatus(p, now) === 'live' ? 0 : 1);
  return posts
    .filter((p) => isVisibleOnSite(p, now))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (rank(a) === 1) return time(a.startAt) - time(b.startAt);
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}

/** Expired posts, most recently ended first. */
export function selectPastPosts<P extends Post>(
  posts: readonly P[],
  now: Date = new Date(),
  limit = 6,
): P[] {
  return posts
    .filter((p) => getPostStatus(p, now) === 'expired')
    .sort((a, b) => (effectiveEndMs(b) ?? 0) - (effectiveEndMs(a) ?? 0))
    .slice(0, limit);
}

/** The single announcement-bar post: first LIVE post flagged for the bar (pinned, then newest). */
export function selectAnnouncement<P extends Post>(
  posts: readonly P[],
  now: Date = new Date(),
): P | null {
  return (
    posts
      .filter((p) => p.showInAnnouncementBar && getPostStatus(p, now) === 'live')
      .sort((a, b) =>
        a.pinned !== b.pinned
          ? a.pinned
            ? -1
            : 1
          : Date.parse(b.createdAt) - Date.parse(a.createdAt),
      )[0] ?? null
  );
}

export const POST_STATUS_LABEL: Record<PostStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  upcoming: 'Upcoming',
  live: 'Live',
  expired: 'Expired',
};

export const POST_TYPE_LABEL: Record<Post['type'], string> = {
  event: 'Event',
  announcement: 'Announcement',
  offer: 'Offer',
  discount: 'Discount',
};
