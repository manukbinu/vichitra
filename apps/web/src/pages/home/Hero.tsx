import { Link } from 'react-router';
import { CATEGORY_META, type CategoryId, type SettingsDoc } from '@vichitra/shared';
import { useBookingTarget } from '@/app/booking-target.ts';
import { BrandArt } from '@/components/BrandArt.tsx';
import btn from '@/components/Button.module.css';
import { Icon } from '@/components/Icon.tsx';
import { Picture } from '@/components/Picture.tsx';
import { SkinChooser } from '@/components/SkinChooser.tsx';
import { generalWhatsAppHref } from '@/lib/booking.ts';
import { categoryName, categoryOf, fill, orderedLines, splitAround } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { Ambient } from '@/theme/Ambient.tsx';
import styles from './Hero.module.css';

/** A brand-message line with its category's name set in that skin's ink. */
function Line({ text, word, lead }: { text: string; word: string; lead: boolean }) {
  const parts = splitAround(text, word);
  return (
    <span className={cx(styles.line, lead && styles.lead)}>
      {parts ? (
        <>
          {parts[0]}
          <em className={styles.ink}>{parts[1]}</em>
          {parts[2]}
        </>
      ) : (
        text
      )}
    </span>
  );
}

/**
 * "Wear a different story." Brand-message lines name today's (or the chosen) skin first;
 * skin; the visual is that skin's cover photo, or the brand art until one is uploaded.
 */
export function Hero({ settings, active }: { settings: SettingsDoc; active: CategoryId }) {
  const registerCta = useBookingTarget();
  const { hero, brandMessage } = settings.home;
  const lines = orderedLines(brandMessage.lines, active, (id) => categoryName(settings, id));
  const category = categoryOf(settings, active);

  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.backdrop} aria-hidden="true">
        <span className={cx('deva', styles.watermark)}>{CATEGORY_META[active].devanagari}</span>
      </div>
      <div className={cx('container', styles.grid)}>
        <div className={styles.copy}>
          {hero.eyebrow && <p className={styles.eyebrow}>{fill(settings, hero.eyebrow)}</p>}
          <h1 id="hero-title" className={styles.title}>
            {lines.map((l, i) => (
              <span key={`${l.category}-${i}`} data-theme={l.category} className={styles.lineWrap}>
                <Line text={l.text} word={categoryName(settings, l.category)} lead={i === 0} />{' '}
              </span>
            ))}
          </h1>
          {hero.subheadline && (
            <p className={cx('pre-line', styles.sub)}>{fill(settings, hero.subheadline)}</p>
          )}
          <div className={styles.ctas}>
            <a
              ref={registerCta}
              href={generalWhatsAppHref(settings)}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(btn.btn, btn.primary, btn.large)}
            >
              <Icon name="whatsapp" />
              <span>{hero.primaryCtaLabel}</span>
            </a>
            <Link
              to={CATEGORY_META[active].route}
              className={cx(btn.btn, btn.secondary, btn.large)}
            >
              <span>{hero.secondaryCtaLabel}</span>
              <Icon name="arrow" size={18} />
            </Link>
          </div>
          <div className={styles.chooser}>
            <SkinChooser settings={settings} active={active} />
          </div>
        </div>

        <div className={styles.visual}>
          {category.coverImage ? (
            <figure className={styles.cover}>
              <Picture
                asset={category.coverImage}
                alt={category.coverAlt}
                sizes="(min-width: 64rem) 42vw, 100vw"
                priority
                className={styles.coverImg}
              />
              <Ambient theme={active} />
              <figcaption className={styles.caption}>
                <span className="deva" aria-hidden="true">
                  {CATEGORY_META[active].devanagari}
                </span>
                <span>
                  {category.name}
                  {category.meaning && ` · ${category.meaning}`}
                </span>
              </figcaption>
            </figure>
          ) : (
            <BrandArt settings={settings} theme={active} />
          )}
        </div>

        {(brandMessage.heading || brandMessage.closing) && (
          <p className={styles.closing}>
            {brandMessage.heading && <strong>{fill(settings, brandMessage.heading)}</strong>}
            {brandMessage.heading && brandMessage.closing && <span aria-hidden="true"> — </span>}
            {brandMessage.closing && <span>{fill(settings, brandMessage.closing)}</span>}
          </p>
        )}
      </div>
    </section>
  );
}
