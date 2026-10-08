import { getPostStatus, selectPastPosts, selectSitePosts, type Post } from '@vichitra/shared';

export interface PostGroups {
  live: Post[];
  upcoming: Post[];
  past: Post[];
}

/** /events grouping: Live now, Coming up (soonest first), Past (most recently ended). */
export function groupPosts(posts: readonly Post[], now: Date, pastLimit = 6): PostGroups {
  const visible = selectSitePosts(posts, now);
  return {
    live: visible.filter((p) => getPostStatus(p, now) === 'live'),
    upcoming: visible.filter((p) => getPostStatus(p, now) === 'upcoming'),
    past: selectPastPosts(posts, now, pastLimit),
  };
}
