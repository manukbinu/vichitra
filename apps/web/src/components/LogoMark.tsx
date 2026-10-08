import defaultMarkUrl from '@vichitra/shared/assets/brand/logo-mark.svg?url';
import type { SettingsDoc } from '@vichitra/shared';
import { cx } from '@/lib/cx.ts';
import { Picture } from './Picture.tsx';
import styles from './LogoMark.module.css';

/**
 * The circular brand mark: the owner's upload (brand.logoMark) or the bundled default SVG.
 * An upload without transparency sits in a bone-coloured medallion so it reads on dark skins.
 */
export function LogoMark({
  settings,
  size,
  decorative = false,
  className,
}: {
  settings: SettingsDoc;
  size: number;
  decorative?: boolean;
  className?: string;
}) {
  const asset = settings.brand.logoMark;
  const alt = decorative ? '' : settings.brand.logoAlt || settings.brand.name;
  if (asset) {
    return (
      <span
        className={cx(styles.mark, !asset.hasAlpha && styles.medallion, className)}
        style={{ width: size, height: size }}
      >
        <Picture asset={asset} alt={alt} sizes={`${size}px`} className={styles.img} />
      </span>
    );
  }
  return (
    <span className={cx(styles.mark, className)} style={{ width: size, height: size }}>
      <img src={defaultMarkUrl} alt={alt} width={200} height={220} className={styles.svg} />
    </span>
  );
}
