import type { RouteObject } from 'react-router';
import { CATEGORY_IDS } from '@vichitra/shared';
import { Home } from '@/pages/home/Home.tsx';
import type { RouteHandle } from './booking-target.ts';
import { BootSplash } from './BootSplash.tsx';
import { Layout } from './Layout.tsx';
import { RouteError } from './RouteError.tsx';

/**
 * Routes. Home ships in the entry chunk (it is the landing page); everything else is a
 * lazy chunk. Category routes share one CategoryPage and force their own skin; unknown
 * paths render NotFound in the Kaal skin (CloudFront also serves /404.html with a 404).
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    Component: Layout,
    ErrorBoundary: RouteError,
    HydrateFallback: BootSplash,
    children: [
      { index: true, Component: Home },
      ...CATEGORY_IDS.map((id): RouteObject => ({
        path: id,
        handle: { theme: id } satisfies RouteHandle,
        lazy: () => import('@/pages/CategoryPage.tsx').then((m) => ({ Component: m.CategoryPage })),
      })),
      {
        path: 'events',
        lazy: () => import('@/pages/EventsPage.tsx').then((m) => ({ Component: m.EventsPage })),
      },
      {
        path: 'contact',
        lazy: () => import('@/pages/ContactPage.tsx').then((m) => ({ Component: m.ContactPage })),
      },
      {
        path: '*',
        handle: { theme: 'kaal' } satisfies RouteHandle,
        lazy: () => import('@/pages/NotFound.tsx').then((m) => ({ Component: m.NotFound })),
      },
    ],
  },
];
