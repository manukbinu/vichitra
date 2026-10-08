import type { ReactNode } from 'react';
import { cx } from '@/lib/cx.ts';
import styles from './Section.module.css';

/** Page section with an editorial index ("02") and a hairline rule. */
export function Section({
  id,
  index,
  heading,
  intro,
  children,
  className,
  wide = false,
}: {
  id?: string;
  index?: number;
  heading?: string;
  intro?: string;
  children?: ReactNode;
  className?: string;
  wide?: boolean;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      className={cx(styles.section, className)}
      aria-labelledby={heading ? headingId : undefined}
    >
      <div className={cx('container', wide && styles.wide)}>
        {(heading || index !== undefined) && (
          <header className={styles.head}>
            {index !== undefined && (
              <span className={styles.index} aria-hidden="true">
                {String(index).padStart(2, '0')}
              </span>
            )}
            {heading && (
              <h2 id={headingId} className={styles.heading}>
                {heading}
              </h2>
            )}
            {intro && <p className={cx('pre-line', styles.intro)}>{intro}</p>}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}
