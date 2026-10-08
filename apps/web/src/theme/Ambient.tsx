import { useRef, type CSSProperties } from 'react';
import type { CategoryId } from '@vichitra/shared';
import { useInView } from '@/lib/hooks.ts';
import styles from './Ambient.module.css';

/** Deterministic ember layout (no Math.random in render). */
const EMBERS = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: -((i * 1.7) % 9),
  duration: 7 + ((i * 3) % 6),
  size: 2 + ((i * 5) % 4),
  drift: ((i % 5) - 2) * 14,
}));

const STARS = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 53 + 7) % 100,
  top: (i * 29 + 13) % 100,
  delay: -((i * 0.9) % 5),
  size: 1 + (i % 3),
}));

/**
 * Per-skin ambient atmosphere, CSS-only: Agni embers, Chandra moon terminator, Kaal
 * time-ring. Paused while offscreen (IntersectionObserver, no scroll listeners) and
 * removed entirely for visitors who prefer reduced motion (see the CSS).
 */
export function Ambient({ theme, className }: { theme: CategoryId; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { rootMargin: '120px' });
  return (
    <div
      ref={ref}
      className={[styles.ambient, className].filter(Boolean).join(' ')}
      data-paused={inView ? undefined : ''}
      data-skin={theme}
      aria-hidden="true"
    >
      {theme === 'agni' &&
        EMBERS.map((e, i) => (
          <span
            key={i}
            className={styles.ember}
            style={
              {
                '--l': `${e.left}%`,
                '--d': `${e.delay}s`,
                '--t': `${e.duration}s`,
                '--s': `${e.size}px`,
                '--x': `${e.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      {theme === 'chandra' && (
        <>
          <span className={styles.moon}>
            <span className={styles.terminator} />
          </span>
          {STARS.map((s, i) => (
            <span
              key={i}
              className={styles.star}
              style={
                {
                  '--l': `${s.left}%`,
                  '--tp': `${s.top}%`,
                  '--d': `${s.delay}s`,
                  '--s': `${s.size}px`,
                } as CSSProperties
              }
            />
          ))}
        </>
      )}
      {theme === 'kaal' && (
        <span className={styles.clock}>
          <span className={styles.ring} />
          <span className={styles.ringInner} />
          <span className={styles.hand} />
        </span>
      )}
    </div>
  );
}
