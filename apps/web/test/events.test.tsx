import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ClockContext, ContentContext, type ContentValue } from '@/content/context.ts';
import { groupPosts } from '@/lib/posts.ts';
import { UI } from '@/lib/ui.ts';
import { EventsPage } from '@/pages/EventsPage.tsx';
import { makePost, seedSettings } from './fixtures.ts';

const NOW = new Date('2026-10-08T12:00:00+05:30');

const posts = [
  makePost({
    id: 'p_live000001',
    title: 'Diwali offer',
    type: 'offer',
    startAt: '2026-10-05T10:00:00+05:30',
    endAt: '2026-10-20T20:00:00+05:30',
    couponCode: 'DIWALI10',
  }),
  makePost({
    id: 'p_soon000001',
    title: 'Mall pop-up',
    type: 'event',
    startAt: '2026-10-18T17:00:00+05:30',
  }),
  makePost({
    id: 'p_soon000002',
    title: 'College fest',
    type: 'event',
    startAt: '2026-10-12T10:00:00+05:30',
  }),
  makePost({
    id: 'p_past000001',
    title: 'Navratri nights',
    type: 'event',
    startAt: '2026-09-25T18:00:00+05:30',
    endAt: '2026-10-02T22:00:00+05:30',
  }),
  makePost({ id: 'p_draft00001', title: 'Secret draft', published: false }),
  makePost({ id: 'p_sched00001', title: 'Scheduled news', publishAt: '2026-10-30T09:00:00+05:30' }),
];

describe('groupPosts (fixed clock)', () => {
  it('splits into live, upcoming (soonest first) and past; hides drafts and scheduled', () => {
    const g = groupPosts(posts, NOW);
    expect(g.live.map((p) => p.id)).toEqual(['p_live000001']);
    expect(g.upcoming.map((p) => p.id)).toEqual(['p_soon000002', 'p_soon000001']);
    expect(g.past.map((p) => p.id)).toEqual(['p_past000001']);
  });

  it('re-evaluates as the clock moves', () => {
    const later = groupPosts(posts, new Date('2026-10-12T11:00:00+05:30'));
    expect(later.live.map((p) => p.id)).toContain('p_soon000002');
  });
});

describe('<EventsPage>', () => {
  it('renders Live now / Coming up / Past with type badges, coupon and CTA', () => {
    const settings = seedSettings();
    const value: ContentValue = {
      settings,
      posts: { schemaVersion: 1, updatedAt: NOW.toISOString(), updatedBy: 'test', posts },
      gallery: null,
      galleryState: 'idle',
      sources: {},
      requestGallery: () => {},
    };
    render(
      <ContentContext.Provider value={value}>
        <ClockContext.Provider value={NOW}>
          <MemoryRouter initialEntries={['/events']}>
            <EventsPage />
          </MemoryRouter>
        </ClockContext.Provider>
      </ContentContext.Provider>,
    );
    const live = screen.getByRole('region', { name: UI.liveNow });
    expect(within(live).getByText('Diwali offer')).toBeInTheDocument();
    expect(within(live).getByText('DIWALI10')).toBeInTheDocument();
    expect(within(live).getByText(/offer/i, { selector: 'span,p' })).toBeInTheDocument();

    const upcoming = screen.getByRole('region', { name: UI.comingUp });
    const titles = within(upcoming)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(titles).toEqual(['College fest', 'Mall pop-up']);

    expect(screen.getByText('Navratri nights').closest('details')).not.toBeNull();
    expect(screen.queryByText('Secret draft')).toBeNull();
    expect(screen.queryByText('Scheduled news')).toBeNull();

    const wa = within(live)
      .getAllByRole('link')
      .find((a) => a.getAttribute('href')?.startsWith('https://wa.me/'));
    expect(wa).toBeDefined();
  });
});
