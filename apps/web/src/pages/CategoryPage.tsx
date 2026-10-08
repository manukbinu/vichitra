import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  CATEGORY_META,
  isCategoryId,
  nextCategory,
  type CategoryId,
  type Design,
} from '@vichitra/shared';
import { useBookingTarget } from '@/app/booking-target.ts';
import { BrandArt } from '@/components/BrandArt.tsx';
import btn from '@/components/Button.module.css';
import { DesignTile } from '@/components/DesignTile.tsx';
import { Icon } from '@/components/Icon.tsx';
import { Lightbox } from '@/components/Lightbox.tsx';
import { Masonry } from '@/components/Masonry.tsx';
import { Picture } from '@/components/Picture.tsx';
import { useGallery, useSettings } from '@/content/hooks.ts';
import { customWhatsAppHref, generalWhatsAppHref } from '@/lib/booking.ts';
import { categoryOf, fill } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { useMasonryColumns } from '@/lib/hooks.ts';
import { UI } from '@/lib/ui.ts';
import { useMeta } from '@/lib/useMeta.ts';
import { Ambient } from '@/theme/Ambient.tsx';
import styles from './CategoryPage.module.css';

/** Tags used in this category, most common first. */
function tagsOf(designs: readonly Design[]): string[] {
  const counts = new Map<string, number>();
  for (const d of designs) for (const t of d.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([t]) => t);
}

/**
 * /agni, /chandra, /kaal — one page, forced skin (route handle). Tag filter and the open
 * design (?tag=…&d=CODE) live in the URL, so every view is shareable.
 */
export function CategoryPage() {
  const settings = useSettings();
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const registerCta = useBookingTarget();
  const columns = useMasonryColumns();
  const { gallery, galleryState } = useGallery();

  const segment = pathname.split('/')[1];
  const id: CategoryId = isCategoryId(segment) ? segment : 'agni';
  const category = categoryOf(settings, id);
  const nextId = nextCategory(id);
  const next = categoryOf(settings, nextId);
  useMeta(settings, {
    title: category.name,
    description: category.tagline || category.description,
  });

  // Cheap derivations (at most 800 designs), recomputed per render.
  const designs = (gallery?.designs ?? [])
    .filter((d) => d.category === id && d.published)
    .sort((a, b) => a.order - b.order);
  const tags = tagsOf(designs);
  const tag = params.get('tag');
  const activeTag = tag && tags.includes(tag) ? tag : null;
  const shown = activeTag ? designs.filter((d) => d.tags.includes(activeTag)) : designs;

  // The lightbox navigates within what is on screen; a shared link to a design that the
  // current filter hides still opens (within the full list).
  const code = params.get('d');
  const shownIndex = code ? shown.findIndex((d) => d.code === code) : -1;
  const list = shownIndex >= 0 ? shown : designs;
  const openIndex =
    shownIndex >= 0 ? shownIndex : code ? designs.findIndex((d) => d.code === code) : -1;

  const updateParams = (mutate: (p: URLSearchParams) => void, keepState = false) => {
    const nextParams = new URLSearchParams(params);
    mutate(nextParams);
    setParams(nextParams, {
      replace: true,
      preventScrollReset: true,
      state: keepState ? state : undefined,
    });
  };

  const closeLightbox = () => {
    // Opened from this grid → step back in history (so Back and ✕ agree); shared link → drop ?d.
    if ((state as { lightbox?: boolean } | null)?.lightbox) navigate(-1);
    else updateParams((p) => p.delete('d'));
  };

  // Return focus to the tile of the design that was open when the lightbox closes.
  const lastCode = useRef<string | null>(null);
  useEffect(() => {
    if (!code && lastCode.current) {
      const tile = document.querySelector<HTMLElement>(
        `[data-code="${CSS.escape(lastCode.current)}"]`,
      );
      tile?.focus({ preventScroll: true });
      tile?.scrollIntoView({ block: 'nearest' });
    }
    lastCode.current = code;
  }, [code]);

  const empty = galleryState === 'ready' && designs.length === 0;
  const loading = !gallery && galleryState !== 'ready';

  return (
    <>
      <header className={styles.head}>
        <div className={styles.headBg} aria-hidden="true">
          <Ambient theme={id} />
        </div>
        <div className={cx('container', styles.headGrid)}>
          <div className={styles.headCopy}>
            <p className={styles.eyebrow}>
              <span className={cx('deva', styles.deva)} aria-hidden="true">
                {CATEGORY_META[id].devanagari}
              </span>
              {category.meaning && <span>{category.meaning}</span>}
            </p>
            <h1 className={styles.title}>{category.name}</h1>
            {category.tagline && (
              <p className={styles.tagline}>{fill(settings, category.tagline, id)}</p>
            )}
            {category.description && (
              <p className={cx('pre-line', styles.description)}>
                {fill(settings, category.description, id)}
              </p>
            )}
            <div className={styles.ctas}>
              <a
                ref={registerCta}
                href={generalWhatsAppHref(settings, id)}
                target="_blank"
                rel="noopener noreferrer"
                className={cx(btn.btn, btn.primary, btn.large)}
              >
                <Icon name="whatsapp" />
                <span>{settings.home.hero.primaryCtaLabel}</span>
              </a>
            </div>
          </div>
          <div className={styles.headVisual}>
            {category.coverImage ? (
              <Picture
                asset={category.coverImage}
                alt={category.coverAlt}
                sizes="30vw"
                className={styles.cover}
              />
            ) : (
              <BrandArt settings={settings} theme={id} />
            )}
          </div>
        </div>
      </header>

      <section
        className={cx('container', styles.gallery)}
        aria-label={UI.designs}
        aria-busy={loading || undefined}
      >
        {tags.length > 1 && (
          <div className={styles.chips} role="group" aria-label={UI.filterByTag}>
            <button
              type="button"
              className={styles.chip}
              aria-pressed={!activeTag}
              onClick={() => updateParams((p) => p.delete('tag'))}
            >
              {UI.allTags}
            </button>
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                className={styles.chip}
                aria-pressed={activeTag === t}
                onClick={() => updateParams((p) => p.set('tag', t))}
              >
                #{t}
              </button>
            ))}
          </div>
        )}

        {loading && (
          <div className={styles.skeleton} aria-hidden="true">
            {Array.from({ length: columns * 2 }, (_, i) => (
              <span
                key={i}
                className={styles.skelTile}
                style={{ aspectRatio: i % 3 === 0 ? '4 / 5' : '3 / 4' }}
              />
            ))}
          </div>
        )}

        {empty && (
          <div className={styles.empty}>
            <span className={cx('deva', styles.emptyDeva)} aria-hidden="true">
              {CATEGORY_META[id].devanagari}
            </span>
            <p className={cx('pre-line', styles.emptyText)}>
              {fill(settings, settings.pages.galleryEmpty, id)}
            </p>
            <a
              href={generalWhatsAppHref(settings, id)}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(btn.btn, btn.whatsapp, btn.large)}
            >
              <Icon name="whatsapp" />
              <span>{settings.home.hero.primaryCtaLabel}</span>
            </a>
          </div>
        )}

        {shown.length > 0 && (
          <Masonry
            items={shown}
            columns={columns}
            label={category.name}
            itemKey={(d) => d.id}
            renderItem={(d) => <DesignTile design={d} to={designSearch(params, d.code)} />}
          />
        )}
        {!loading && !empty && shown.length === 0 && (
          <p className={styles.noMatch}>{UI.noMatches}</p>
        )}

        {settings.pages.galleryCustomCta && !empty && !loading && (
          <p className={styles.custom}>
            <a
              href={customWhatsAppHref(settings)}
              target="_blank"
              rel="noopener noreferrer"
              className={btn.textLink}
            >
              <Icon name="whatsapp" size={18} />
              <span>{fill(settings, settings.pages.galleryCustomCta, id)}</span>
            </a>
          </p>
        )}
      </section>

      {next.visible && (
        <div className="container" data-theme={nextId}>
          <Link to={CATEGORY_META[nextId].route} className={styles.nextLink}>
            <span className={cx('deva', styles.nextDeva)} aria-hidden="true">
              {CATEGORY_META[nextId].devanagari}
            </span>
            <span className={styles.nextText}>
              <span className={styles.nextLabel}>{UI.tomorrowTry(next.name)}</span>
              {next.tagline && (
                <span className={styles.nextTagline}>{fill(settings, next.tagline, nextId)}</span>
              )}
            </span>
            <Icon name="arrow" size={28} className={styles.nextArrow} />
          </Link>
        </div>
      )}

      {openIndex >= 0 && (
        <Lightbox
          settings={settings}
          designs={list}
          index={openIndex}
          onClose={closeLightbox}
          onGo={(c) => updateParams((p) => p.set('d', c), true)}
        />
      )}
    </>
  );
}

/** "?tag=…&d=CODE" keeping the current filter. */
function designSearch(params: URLSearchParams, code: string): string {
  const p = new URLSearchParams(params);
  p.set('d', code);
  return `?${p.toString()}`;
}
