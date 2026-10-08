import type { SettingsDoc } from '@vichitra/shared';
import { LogoMark } from '@/components/LogoMark.tsx';
import styles from './WearOff.module.css';

/**
 * "Let it fade. Then choose again." A design on skin that fades as it scrolls through
 * the viewport (CSS animation-timeline: view(); no JS). Browsers without scroll-driven
 * animations, and visitors who prefer reduced motion, see a static half-faded state.
 */
export function WearOff({ settings, caption }: { settings: SettingsDoc; caption: string }) {
  return (
    <figure className={styles.wear}>
      <div className={styles.skin} aria-hidden="true">
        <span className={styles.ring} />
        <LogoMark settings={settings} size={160} decorative className={styles.design} />
      </div>
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
