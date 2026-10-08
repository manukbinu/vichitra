import { Link } from 'react-router';
import btn from '@/components/Button.module.css';
import { Icon } from '@/components/Icon.tsx';
import { LogoMark } from '@/components/LogoMark.tsx';
import { useSettings } from '@/content/hooks.ts';
import { generalWhatsAppHref } from '@/lib/booking.ts';
import { fill } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import { useMeta } from '@/lib/useMeta.ts';
import { Ambient } from '@/theme/Ambient.tsx';
import styles from './NotFound.module.css';

/** Unknown paths: Kaal skin (forced by the route handle), a fading mark and a way home. */
export function NotFound() {
  const settings = useSettings();
  const heading = fill(settings, settings.pages.notFoundHeading);
  useMeta(settings, {
    title: heading,
    description: fill(settings, settings.pages.notFoundBody),
    noindex: true,
  });

  return (
    <div className={cx('container', styles.wrap)}>
      <div className={styles.art} aria-hidden="true">
        <Ambient theme="kaal" />
        <LogoMark settings={settings} size={150} decorative className={styles.mark} />
      </div>
      <p className={styles.code} aria-hidden="true">
        404
      </p>
      <h1 className={styles.heading}>{heading}</h1>
      {settings.pages.notFoundBody && (
        <p className={cx('pre-line', styles.body)}>{fill(settings, settings.pages.notFoundBody)}</p>
      )}
      <div className={styles.actions}>
        <Link to="/" className={cx(btn.btn, btn.primary)}>
          <Icon name="arrowLeft" size={18} />
          <span>{UI.backHome}</span>
        </Link>
        <a
          href={generalWhatsAppHref(settings)}
          target="_blank"
          rel="noopener noreferrer"
          className={cx(btn.btn, btn.secondary)}
        >
          <Icon name="whatsapp" size={18} />
          <span>{UI.whatsapp}</span>
        </a>
      </div>
    </div>
  );
}
