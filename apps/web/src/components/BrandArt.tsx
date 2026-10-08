import { CATEGORY_META, type CategoryId, type SettingsDoc } from '@vichitra/shared';
import { cx } from '@/lib/cx.ts';
import { Ambient } from '@/theme/Ambient.tsx';
import { LogoMark } from './LogoMark.tsx';
import styles from './BrandArt.module.css';

/**
 * Hero art used until the owner uploads a cover photo for the active skin: the brand
 * mark inside sacred-geometry rings, the skin's Devanagari name and its ambient effect.
 * Decorative only — the hero text carries the meaning.
 */
export function BrandArt({
  settings,
  theme,
  className,
}: {
  settings: SettingsDoc;
  theme: CategoryId;
  className?: string;
}) {
  return (
    <div className={cx(styles.art, className)} aria-hidden="true">
      <span className={styles.halo} />
      <span className={styles.ringOuter} />
      <span className={styles.ringInner} />
      <span className={cx('deva', styles.deva)}>{CATEGORY_META[theme].devanagari}</span>
      <Ambient theme={theme} />
      <LogoMark settings={settings} size={160} decorative className={styles.mark} />
    </div>
  );
}
