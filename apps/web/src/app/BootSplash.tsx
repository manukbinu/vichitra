import defaultMarkUrl from '@vichitra/shared/assets/brand/logo-mark.svg?url';
import { UI } from '@/lib/ui.ts';
import styles from './BootSplash.module.css';

/** First-visit splash while settings.json (or the seed fallback) arrives. Usually < 1 frame. */
export function BootSplash() {
  return (
    <div className={styles.splash} role="status">
      <img src={defaultMarkUrl} alt="" width={200} height={220} className={styles.mark} />
      <span className="visually-hidden">{UI.loading}</span>
    </div>
  );
}
