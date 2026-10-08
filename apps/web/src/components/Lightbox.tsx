import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { CATEGORY_META, type Design, type SettingsDoc } from '@vichitra/shared';
import { designWhatsAppHref } from '@/lib/booking.ts';
import { categoryName } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import btn from './Button.module.css';
import { Icon } from './Icon.tsx';
import { Picture } from './Picture.tsx';
import styles from './Lightbox.module.css';

const SWIPE_PX = 48;

/**
 * Design lightbox on a native modal <dialog> (focus trap, Esc and inert background from
 * the browser). The open design lives in the URL (?d=CODE): Back closes it, links share
 * it. ←/→ and swipe move through the current (filtered) list.
 */
export function Lightbox({
  settings,
  designs,
  index,
  onClose,
  onGo,
}: {
  settings: SettingsDoc;
  designs: readonly Design[];
  index: number;
  onClose: () => void;
  onGo: (code: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();
  const design = designs[index];
  const count = designs.length;
  const prev = designs[(index - 1 + count) % count];
  const next = designs[(index + 1) % count];

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    return () => {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      else dialog.removeAttribute('open');
    };
  }, []);

  if (!design) return null;

  const go = (d: Design | undefined) => {
    if (d && count > 1) onGo(d.code);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(prev);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(next);
    }
  };

  // Clicking the backdrop (the dialog box itself, outside the frame) closes.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const onPointerDown = (e: PointerEvent) => {
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? next : prev);
  };

  return (
    // A modal <dialog> is interactive: ←/→ page through designs; a click on the backdrop closes.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      data-theme={design.category}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={onKeyDown}
      onClick={onClick}
    >
      <div className={styles.frame}>
        <button type="button" className={cx(styles.iconButton, styles.close)} onClick={onClose}>
          <Icon name="close" size={22} />
          <span className="visually-hidden">{UI.closeDesign}</span>
        </button>

        <figure className={styles.figure} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
          <Picture
            key={design.code}
            asset={design.image}
            alt={design.alt}
            sizes="(min-width: 64rem) 60vw, 100vw"
            priority
            className={styles.image}
          />
        </figure>

        <div className={styles.info}>
          <p className={styles.kicker}>
            <span className={styles.code}>{design.code}</span>
            <span aria-hidden="true">·</span>
            <span>
              <span className="deva" aria-hidden="true">
                {CATEGORY_META[design.category].devanagari}
              </span>{' '}
              {categoryName(settings, design.category)}
            </span>
          </p>
          <h2 id={titleId} className={styles.title}>
            {design.title}
          </h2>
          {design.description && (
            <p className={cx('pre-line', styles.description)}>{design.description}</p>
          )}
          {design.note && <p className={styles.note}>{design.note}</p>}
          {design.tags.length > 0 && (
            <ul className={styles.tags}>
              {design.tags.map((t) => (
                <li key={t}>#{t}</li>
              ))}
            </ul>
          )}
          <a
            href={designWhatsAppHref(settings, design)}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(btn.btn, btn.whatsapp, btn.large, styles.book)}
          >
            <Icon name="whatsapp" />
            <span>{UI.bookDesign}</span>
          </a>
          {count > 1 && (
            <div className={styles.pager}>
              <button type="button" className={styles.iconButton} onClick={() => go(prev)}>
                <Icon name="arrowLeft" size={20} />
                <span className="visually-hidden">{UI.prevDesign}</span>
              </button>
              <p className={styles.counter} aria-live="polite">
                {UI.designOf(index + 1, count)}
                <span className="visually-hidden">
                  {' '}
                  — {design.code} {design.title}
                </span>
              </p>
              <button type="button" className={styles.iconButton} onClick={() => go(next)}>
                <Icon name="arrow" size={20} />
                <span className="visually-hidden">{UI.nextDesign}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
