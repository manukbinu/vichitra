import { Link } from 'react-router';
import {
  CATEGORY_META,
  safeHref,
  selectSitePosts,
  type Design,
  type PostsDoc,
  type SettingsDoc,
} from '@vichitra/shared';
import btn from '@/components/Button.module.css';
import { DesignTile } from '@/components/DesignTile.tsx';
import { Icon } from '@/components/Icon.tsx';
import { Reveal } from '@/components/Motion.tsx';
import { Picture } from '@/components/Picture.tsx';
import { PostCard } from '@/components/PostCard.tsx';
import { Section } from '@/components/Section.tsx';
import { fill, visibleCategories } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import { WearOff } from './WearOff.tsx';
import styles from './Sections.module.css';

export function Manifesto({ settings, index }: { settings: SettingsDoc; index: number }) {
  const { heading, body } = settings.home.manifesto;
  if (!heading && !body) return null;
  return (
    <section
      className={styles.manifesto}
      aria-labelledby={heading ? 'manifesto-heading' : undefined}
    >
      <div className={cx('container', styles.manifestoGrid)}>
        <p className={styles.index} aria-hidden="true">
          {String(index).padStart(2, '0')}
        </p>
        <Reveal>
          {heading && (
            <h2 id="manifesto-heading" className={styles.manifestoHeading}>
              {fill(settings, heading)}
            </h2>
          )}
          {body && <p className={cx('pre-line', styles.manifestoBody)}>{fill(settings, body)}</p>}
        </Reveal>
      </div>
    </section>
  );
}

export function Portals({ settings, index }: { settings: SettingsDoc; index: number }) {
  const cats = visibleCategories(settings);
  if (!cats.length) return null;
  return (
    <Section
      id="portals"
      index={index}
      heading={fill(settings, settings.home.portals.heading)}
      intro={fill(settings, settings.home.portals.body)}
    >
      <ul className={styles.portals}>
        {cats.map((c, i) => (
          <li key={c.id} data-theme={c.id} className={styles.portal}>
            <Reveal delay={i * 0.08} className={styles.portalInner}>
              <Link to={CATEGORY_META[c.id].route} className={styles.portalLink}>
                <span className={styles.portalMedia}>
                  {c.coverImage ? (
                    <Picture
                      asset={c.coverImage}
                      alt=""
                      sizes="(min-width: 56rem) 33vw, 100vw"
                      className={styles.portalImg}
                    />
                  ) : (
                    <span className={cx('deva', styles.portalDeva)} aria-hidden="true">
                      {CATEGORY_META[c.id].devanagari}
                    </span>
                  )}
                </span>
                <span className={styles.portalText}>
                  <span className={styles.portalMeaning}>
                    <span className="deva" aria-hidden="true">
                      {CATEGORY_META[c.id].devanagari}
                    </span>
                    {c.meaning && <span> · {c.meaning}</span>}
                  </span>
                  <span className={styles.portalName}>{c.name}</span>
                  {c.tagline && (
                    <span className={styles.portalTagline}>{fill(settings, c.tagline, c.id)}</span>
                  )}
                  <span className={styles.portalGo} aria-hidden="true">
                    <Icon name="arrow" size={20} />
                  </span>
                </span>
              </Link>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function FeaturedRail({
  settings,
  designs,
  index,
}: {
  settings: SettingsDoc;
  designs: Design[];
  index: number;
}) {
  if (!designs.length) return null;
  return (
    <Section
      id="featured"
      index={index}
      heading={fill(settings, settings.home.featured.heading)}
      intro={fill(settings, settings.home.featured.body)}
      wide
    >
      <ul className={styles.rail}>
        {designs.map((d) => (
          <li
            key={d.id}
            className={styles.railItem}
            data-theme={d.category}
            style={{ aspectRatio: `${d.image.width} / ${d.image.height}` }}
          >
            <DesignTile
              design={d}
              to={`${CATEGORY_META[d.category].route}?d=${encodeURIComponent(d.code)}`}
              sizes="(min-width: 48rem) 22rem, 70vw"
              inPage={false}
            />
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function HowItWorks({ settings, index }: { settings: SettingsDoc; index: number }) {
  const { heading, steps } = settings.home.howItWorks;
  return (
    <Section id="how" index={index} heading={fill(settings, heading)}>
      <ol className={styles.steps}>
        {steps.map((s, i) => (
          <li key={i} className={styles.step}>
            <Reveal delay={i * 0.06}>
              <span className={styles.stepIcon}>
                <Icon name={s.icon} size={24} />
              </span>
              <span className={styles.stepNo} aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <h3 className={styles.stepTitle}>{fill(settings, s.title)}</h3>
              {s.body && (
                <p className={cx('pre-line', styles.stepBody)}>{fill(settings, s.body)}</p>
              )}
            </Reveal>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function WhyTemporary({ settings, index }: { settings: SettingsDoc; index: number }) {
  const { heading, caption, cards } = settings.home.whyTemporary;
  return (
    <Section id="why" index={index} heading={fill(settings, heading)}>
      <div className={styles.why}>
        <WearOff settings={settings} caption={fill(settings, caption)} />
        {cards.length > 0 && (
          <ul className={styles.cards}>
            {cards.map((c, i) => (
              <li key={i} className={styles.card}>
                <Reveal delay={i * 0.06}>
                  <h3 className={styles.cardTitle}>{fill(settings, c.title)}</h3>
                  {c.body && (
                    <p className={cx('pre-line', styles.cardBody)}>{fill(settings, c.body)}</p>
                  )}
                </Reveal>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}

export function EventsStrip({
  settings,
  posts,
  now,
  index,
}: {
  settings: SettingsDoc;
  posts: PostsDoc | null;
  now: Date;
  index: number;
}) {
  const items = posts ? selectSitePosts(posts.posts, now).slice(0, 3) : [];
  if (!items.length) return null;
  const { heading, linkLabel } = settings.home.eventsStrip;
  return (
    <Section id="happening" index={index} heading={fill(settings, heading)}>
      <ul className={styles.events}>
        {items.map((p) => (
          <li key={p.id}>
            <PostCard post={p} settings={settings} now={now} compact />
          </li>
        ))}
      </ul>
      {linkLabel && (
        <Link to="/events" className={cx(btn.textLink, styles.more)}>
          <span>{fill(settings, linkLabel)}</span>
          <Icon name="arrow" size={18} />
        </Link>
      )}
    </Section>
  );
}

export function InstagramCard({ settings }: { settings: SettingsDoc }) {
  const href = safeHref(settings.socials.instagram.url);
  const { heading, body, buttonLabel } = settings.home.instagramCta;
  if (!href) return null;
  const handle = settings.socials.instagram.handle;
  return (
    <section className={styles.insta} aria-labelledby="insta-heading">
      <div className="container">
        <Reveal className={styles.instaCard}>
          <div className={styles.instaText}>
            {handle && <p className={styles.instaHandle}>{UI.followHandle(handle)}</p>}
            <h2 id="insta-heading" className={styles.instaHeading}>
              {fill(settings, heading)}
            </h2>
            {body && <p className={cx('pre-line', styles.instaBody)}>{fill(settings, body)}</p>}
          </div>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(btn.btn, btn.primary, btn.large)}
          >
            <Icon name="instagram" />
            <span>{buttonLabel}</span>
          </a>
        </Reveal>
      </div>
    </section>
  );
}
