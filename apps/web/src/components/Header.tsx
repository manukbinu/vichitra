import { useEffect, useId, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { CATEGORY_META, type SettingsDoc } from '@vichitra/shared';
import { callHref, generalWhatsAppHref } from '@/lib/booking.ts';
import { visibleCategories } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import btn from './Button.module.css';
import { Icon } from './Icon.tsx';
import { LogoMark } from './LogoMark.tsx';
import styles from './Header.module.css';

/** Sticky header: mark + wordmark, category/events/contact nav, Book button, mobile menu. */
export function Header({ settings }: { settings: SettingsDoc }) {
  const { pathname } = useLocation();
  // The menu belongs to the page it was opened on: navigating closes it with no effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const menuId = useId();
  const categories = visibleCategories(settings);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenOn(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const links = (
    <>
      {categories.map((c) => (
        <li key={c.id}>
          <NavLink to={CATEGORY_META[c.id].route} className={styles.navLink} data-skin={c.id}>
            <span className={cx('deva', styles.navDeva)} aria-hidden="true">
              {CATEGORY_META[c.id].devanagari}
            </span>
            <span>{c.name}</span>
          </NavLink>
        </li>
      ))}
      <li>
        <NavLink to="/events" className={styles.navLink}>
          <span>{UI.events}</span>
        </NavLink>
      </li>
      <li>
        <NavLink to="/contact" className={styles.navLink}>
          <span>{UI.contact}</span>
        </NavLink>
      </li>
    </>
  );

  return (
    <header className={styles.header} data-open={open || undefined}>
      <div className={cx('container', styles.bar)}>
        <Link to="/" className={styles.brand}>
          <LogoMark settings={settings} size={38} decorative />
          <span className={styles.wordmark}>{settings.brand.name}</span>
        </Link>

        <nav aria-label={UI.mainNav} className={styles.desktopNav}>
          <ul className={styles.navList}>{links}</ul>
        </nav>

        <div className={styles.actions}>
          <a
            href={generalWhatsAppHref(settings)}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(btn.btn, btn.primary, btn.small, styles.book)}
          >
            <Icon name="whatsapp" size={18} />
            <span>{UI.book}</span>
          </a>
          <button
            type="button"
            className={styles.menuButton}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpenOn(open ? null : pathname)}
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
            <span className="visually-hidden">{open ? UI.closeMenu : UI.menu}</span>
          </button>
        </div>
      </div>

      <div id={menuId} className={styles.panel} hidden={!open}>
        <nav aria-label={UI.mainNav} className="container">
          <ul className={styles.panelList}>{links}</ul>
          <div className={styles.panelActions}>
            <a
              href={generalWhatsAppHref(settings)}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(btn.btn, btn.whatsapp, btn.large, btn.block)}
            >
              <Icon name="whatsapp" />
              <span>{settings.home.hero.primaryCtaLabel}</span>
            </a>
            <a
              href={callHref(settings)}
              className={cx(btn.btn, btn.secondary, btn.large, btn.block)}
            >
              <Icon name="phone" />
              <span>
                {UI.call} {settings.contact.phoneDisplay}
              </span>
            </a>
          </div>
        </nav>
      </div>
    </header>
  );
}
