import { POST_STATUS_LABEL, type PostStatus, type PostType } from '@vichitra/shared';

/** Badge tone per post status (shared by the dashboard and the posts list). */
export const STATUS_TONE: Record<
  PostStatus,
  'neutral' | 'success' | 'warning' | 'info' | 'danger'
> = {
  draft: 'neutral',
  scheduled: 'info',
  upcoming: 'warning',
  live: 'success',
  expired: 'danger',
};

export const STATUS_HELP: Record<PostStatus, string> = {
  draft: 'Not on the website (Published is off).',
  scheduled: 'Will appear on the website at the “Show from” time.',
  upcoming: 'On the website as “Coming up”.',
  live: 'On the website now.',
  expired: 'Ended — shown under “Past” on the website.',
};

export const statusLabel = (s: PostStatus) => POST_STATUS_LABEL[s];

export const TYPE_HELP: Record<PostType, string> = {
  event: 'Something happening on a date — a pop-up, a wedding season, a workshop.',
  announcement: 'News for customers — new designs, holidays, a new location.',
  offer: 'A deal for a limited time — e.g. “2 designs for the price of 1”.',
  discount: 'A price discount, usually with a coupon code.',
};
