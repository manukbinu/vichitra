import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Outlet, ScrollRestoration, useLocation, useNavigation } from 'react-router';
import { istParts } from '@vichitra/shared';
import { AnnouncementBar } from '@/components/AnnouncementBar.tsx';
import { FloatingBook } from '@/components/FloatingBook.tsx';
import { Footer } from '@/components/Footer.tsx';
import { Header } from '@/components/Header.tsx';
import { useContent, useNow } from '@/content/hooks.ts';
import { UI } from '@/lib/ui.ts';
import { applyTheme } from '@/theme/theme.ts';
import { BookingTargetContext } from './booking-target.ts';
import { BootSplash } from './BootSplash.tsx';
import { useActiveTheme } from './useActiveTheme.ts';
import styles from './Layout.module.css';

export function Layout() {
  const { settings, posts } = useContent();
  const now = useNow();
  const active = useActiveTheme();
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const [bookingTarget, setBookingTarget] = useState<Element | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const firstPath = useRef(pathname);

  useLayoutEffect(() => applyTheme(active), [active]);

  // After client-side navigation, move focus to the new page (screen readers + keyboard).
  useEffect(() => {
    if (firstPath.current === pathname) return;
    firstPath.current = '';
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  if (!settings) return <BootSplash />;

  return (
    <BookingTargetContext.Provider value={setBookingTarget}>
      <a href="#main" className={styles.skip}>
        {UI.skipToContent}
      </a>
      <AnnouncementBar settings={settings} posts={posts} now={now} />
      <Header settings={settings} />
      {navigation.state === 'loading' && (
        <div className={styles.progress} role="progressbar" aria-label={UI.pageLoading} />
      )}
      <main id="main" ref={mainRef} tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
      <Footer settings={settings} year={istParts(now).year} />
      <FloatingBook settings={settings} target={bookingTarget} />
      <ScrollRestoration />
    </BookingTargetContext.Provider>
  );
}
