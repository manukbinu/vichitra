import { describe, expect, it } from 'vitest';
import {
  getPostStatus,
  selectAnnouncement,
  selectPastPosts,
  selectSitePosts,
  type Post,
} from '../src/index.ts';
import { createDemoContent } from '../src/seed/demo.ts';

const base = {
  type: 'offer',
  published: true,
  publishAt: null,
  startAt: null,
  endAt: null,
  allDay: false,
} as const;
const at = (iso: string) => new Date(iso);

export function statusSuite(label: string) {
  describe(`post status (${label})`, () => {
    it('draft / scheduled / upcoming / live / expired', () => {
      const now = at('2026-11-15T12:00:00+05:30');
      expect(getPostStatus({ ...base, published: false }, now)).toBe('draft');
      expect(getPostStatus({ ...base, publishAt: '2026-11-16T00:00:00+05:30' }, now)).toBe(
        'scheduled',
      );
      expect(getPostStatus({ ...base, startAt: '2026-11-20T10:00:00+05:30' }, now)).toBe(
        'upcoming',
      );
      expect(getPostStatus({ ...base }, now)).toBe('live');
      expect(getPostStatus({ ...base, endAt: '2026-11-14T10:00:00+05:30' }, now)).toBe('expired');
    });

    it('allDay end date stays live until 23:59:59 IST', () => {
      const p = { ...base, endAt: '2026-11-15T00:00:00+05:30', allDay: true };
      expect(getPostStatus(p, at('2026-11-15T23:59:59+05:30'))).toBe('live');
      expect(getPostStatus(p, at('2026-11-16T00:00:00+05:30'))).toBe('expired');
      // 23:59 IST is 18:29 UTC — must not depend on the machine TZ.
      expect(getPostStatus(p, new Date(Date.UTC(2026, 10, 15, 18, 29, 0)))).toBe('live');
      expect(getPostStatus(p, new Date(Date.UTC(2026, 10, 15, 18, 31, 0)))).toBe('expired');
    });

    it('events without an end date end with their start day (IST)', () => {
      const ev = { ...base, type: 'event', startAt: '2026-11-15T18:00:00+05:30' } as const;
      expect(getPostStatus(ev, at('2026-11-15T17:00:00+05:30'))).toBe('upcoming');
      expect(getPostStatus(ev, at('2026-11-15T23:00:00+05:30'))).toBe('live');
      expect(getPostStatus(ev, at('2026-11-16T00:00:01+05:30'))).toBe('expired');
    });

    it('selects site posts, past posts and the announcement', () => {
      const now = at('2026-11-15T12:00:00+05:30');
      const { posts } = createDemoContent(now);
      const all = posts.posts as Post[];
      const site = selectSitePosts(all, now).map((p) => p.id);
      expect(site[0]).toBe('p_demolive01'); // pinned first
      expect(site).toContain('p_demoupcom1');
      expect(site).not.toContain('p_demoexpir1');
      expect(site).not.toContain('p_demosched1');
      expect(site).not.toContain('p_demodraft1');
      expect(selectPastPosts(all, now).map((p) => p.id)).toEqual(['p_demoexpir1']);
      expect(selectAnnouncement(all, now)?.id).toBe('p_demobar001');
    });
  });
}
