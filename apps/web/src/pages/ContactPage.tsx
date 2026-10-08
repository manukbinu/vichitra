import { safeHref } from '@vichitra/shared';
import { useBookingTarget } from '@/app/booking-target.ts';
import btn from '@/components/Button.module.css';
import { Icon } from '@/components/Icon.tsx';
import { Visit } from '@/components/Visit.tsx';
import { useSettings } from '@/content/hooks.ts';
import { callHref, generalWhatsAppHref } from '@/lib/booking.ts';
import { fill } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import { useMeta } from '@/lib/useMeta.ts';
import styles from './ContactPage.module.css';

/** /contact — bookings happen on WhatsApp or by phone only; no forms, no accounts. */
export function ContactPage() {
  const settings = useSettings();
  const bookingTarget = useBookingTarget();
  const { contact, socials } = settings;
  const instagram = safeHref(socials.instagram.url);
  const email = contact.email ? safeHref(`mailto:${contact.email}`) : null;
  const others = socials.others.flatMap((o) => {
    const href = safeHref(o.url);
    return href ? [{ href, label: o.label || o.platform }] : [];
  });
  const heading = fill(settings, settings.pages.contactHeading) || UI.contact;
  useMeta(settings, { title: UI.contact, description: fill(settings, settings.pages.contactBody) });

  return (
    <div className={cx('container', styles.page)}>
      <header className={styles.head}>
        <h1 className={styles.title}>{heading}</h1>
        {settings.pages.contactBody && (
          <p className={cx('pre-line', styles.intro)}>
            {fill(settings, settings.pages.contactBody)}
          </p>
        )}
      </header>

      <ul className={styles.cards}>
        <li className={cx(styles.card, styles.primaryCard)}>
          <p className={styles.label}>{UI.whatsapp}</p>
          <p className={styles.value}>{contact.phoneDisplay}</p>
          <a
            ref={bookingTarget}
            href={generalWhatsAppHref(settings)}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(btn.btn, btn.whatsapp, btn.large, btn.block)}
          >
            <Icon name="whatsapp" size={20} />
            <span>{settings.home.hero.primaryCtaLabel}</span>
          </a>
        </li>
        <li className={styles.card}>
          <p className={styles.label}>{UI.call}</p>
          <p className={styles.value}>{contact.phoneDisplay}</p>
          <a href={callHref(settings)} className={cx(btn.btn, btn.secondary, btn.large, btn.block)}>
            <Icon name="phone" size={20} />
            <span>
              {UI.call} {contact.phoneDisplay}
            </span>
          </a>
        </li>
        {instagram && (
          <li className={styles.card}>
            <p className={styles.label}>{UI.instagram}</p>
            <p className={styles.value}>
              {socials.instagram.handle ? UI.followHandle(socials.instagram.handle) : UI.instagram}
            </p>
            <a
              href={instagram}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(btn.btn, btn.secondary, btn.large, btn.block)}
            >
              <Icon name="instagram" size={20} />
              <span>{settings.home.instagramCta.buttonLabel}</span>
            </a>
          </li>
        )}
      </ul>

      {(email || others.length > 0) && (
        <ul className={styles.extra}>
          {email && (
            <li>
              <a href={email} className={btn.textLink}>
                <Icon name="mail" size={18} />
                <span>{contact.email}</span>
              </a>
            </li>
          )}
          {others.map((o) => (
            <li key={o.href}>
              <a href={o.href} target="_blank" rel="noopener noreferrer" className={btn.textLink}>
                <Icon name="link" size={18} />
                <span>{o.label}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className={styles.visit}>
        <Visit settings={settings} />
      </div>
    </div>
  );
}
