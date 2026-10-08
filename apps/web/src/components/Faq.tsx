import type { SettingsDoc } from '@vichitra/shared';
import { fill } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import styles from './Faq.module.css';

/** FAQ as native <details>: keyboard, screen readers and find-in-page work for free. */
export function Faq({ settings }: { settings: SettingsDoc }) {
  const items = settings.faq.filter((f) => f.visible);
  if (!items.length) return null;
  return (
    <div className={styles.list}>
      {items.map((f) => (
        <details key={f.id} className={styles.item} name="faq">
          <summary className={styles.q}>
            <span>{fill(settings, f.q)}</span>
            <span className={styles.icon} aria-hidden="true" />
          </summary>
          <p className={cx('pre-line', styles.a)}>{fill(settings, f.a)}</p>
        </details>
      ))}
    </div>
  );
}
