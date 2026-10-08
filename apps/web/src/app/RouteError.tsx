import { useContent } from '@/content/hooks.ts';
import { Icon } from '@/components/Icon.tsx';
import btn from '@/components/Button.module.css';
import { callHref, generalWhatsAppHref } from '@/lib/booking.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import styles from './RouteError.module.css';

/**
 * Last-resort error screen (e.g. a lazy chunk from an older deploy failed to load).
 * Booking still works: WhatsApp and Call come from whatever settings are in memory.
 */
export function RouteError() {
  const { settings } = useContent();
  return (
    <div className={cx('container', styles.wrap)} role="alert">
      <h1 className={styles.heading}>{UI.errorHeading}</h1>
      <p className={styles.body}>{UI.errorBody}</p>
      <div className={styles.actions}>
        <button
          type="button"
          className={cx(btn.btn, btn.primary)}
          onClick={() => window.location.reload()}
        >
          <Icon name="refresh" size={18} />
          <span>{UI.reload}</span>
        </button>
        {settings && (
          <>
            <a
              href={generalWhatsAppHref(settings)}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(btn.btn, btn.whatsapp)}
            >
              <Icon name="whatsapp" size={18} />
              <span>{UI.whatsapp}</span>
            </a>
            <a href={callHref(settings)} className={cx(btn.btn, btn.secondary)}>
              <Icon name="phone" size={18} />
              <span>
                {UI.call} {settings.contact.phoneDisplay}
              </span>
            </a>
          </>
        )}
      </div>
    </div>
  );
}
