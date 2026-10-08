import { Link } from 'react-router';
import { CATEGORY_META, safeHref, type SettingsDoc } from '@vichitra/shared';
import { callHref, generalWhatsAppHref } from '@/lib/booking.ts';
import { fill, visibleCategories } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import { Icon } from './Icon.tsx';
import { LogoMark } from './LogoMark.tsx';
import styles from './Footer.module.css';

export function Footer({ settings, year }: { settings: SettingsDoc; year: number }) {
  const instagram = safeHref(settings.socials.instagram.url);
  const email = settings.contact.email ? safeHref(`mailto:${settings.contact.email}`) : null;
  const handle = settings.socials.instagram.handle;
  return (
    <footer className={styles.footer}>
      <div className={cx('container', styles.grid)}>
        <div>
          <div className={styles.brand}>
            <LogoMark settings={settings} size={52} decorative />
            <div>
              <p className={styles.name}>{settings.brand.name}</p>
              {settings.brand.tagline && <p className={styles.tagline}>{settings.brand.tagline}</p>}
            </div>
          </div>
          {settings.footer.text && (
            <p className={cx('pre-line', styles.text)}>{fill(settings, settings.footer.text)}</p>
          )}
        </div>

        <nav aria-label={UI.footerNav}>
          <ul className={styles.list}>
            {visibleCategories(settings).map((c) => (
              <li key={c.id}>
                <Link to={CATEGORY_META[c.id].route}>{c.name}</Link>
              </li>
            ))}
            <li>
              <Link to="/events">{UI.events}</Link>
            </li>
            <li>
              <Link to="/contact">{UI.contact}</Link>
            </li>
          </ul>
        </nav>

        <ul className={styles.list}>
          <li>
            <a href={generalWhatsAppHref(settings)} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={18} />
              <span>{UI.whatsapp}</span>
            </a>
          </li>
          <li>
            <a href={callHref(settings)}>
              <Icon name="phone" size={18} />
              <span>{settings.contact.phoneDisplay}</span>
            </a>
          </li>
          {instagram && (
            <li>
              <a href={instagram} target="_blank" rel="noopener noreferrer">
                <Icon name="instagram" size={18} />
                <span>{handle ? UI.followHandle(handle) : UI.instagram}</span>
              </a>
            </li>
          )}
          {email && (
            <li>
              <a href={email}>
                <Icon name="mail" size={18} />
                <span>{settings.contact.email}</span>
              </a>
            </li>
          )}
        </ul>
      </div>

      <div className={cx('container', styles.bottom)}>
        <p className={styles.disclaimer}>{settings.footer.disclaimer}</p>
        <p className={styles.copy}>
          © {year} {settings.footer.copyrightName}
        </p>
      </div>
    </footer>
  );
}
