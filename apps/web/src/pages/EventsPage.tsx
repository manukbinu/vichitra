import { safeHref } from '@vichitra/shared';
import btn from '@/components/Button.module.css';
import { Icon } from '@/components/Icon.tsx';
import { PostCard } from '@/components/PostCard.tsx';
import { useContent, useNow, useSettings } from '@/content/hooks.ts';
import { fill } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { groupPosts } from '@/lib/posts.ts';
import { UI } from '@/lib/ui.ts';
import { useMeta } from '@/lib/useMeta.ts';
import styles from './EventsPage.module.css';

/**
 * /events — Live now, Coming up, Past (collapsed). Statuses are evaluated in the
 * browser against the shared clock (re-checked every minute and on tab focus).
 */
export function EventsPage() {
  const settings = useSettings();
  const { posts } = useContent();
  const now = useNow();
  const heading = fill(settings, settings.home.eventsStrip.heading) || UI.events;
  useMeta(settings, { title: UI.events, description: fill(settings, settings.pages.eventsIntro) });

  const groups = groupPosts(posts?.posts ?? [], now);
  const instagram = safeHref(settings.socials.instagram.url);
  const nothingOn = groups.live.length === 0 && groups.upcoming.length === 0;

  return (
    <div className={cx('container', styles.page)}>
      <header className={styles.head}>
        <h1 className={styles.title}>{heading}</h1>
        {settings.pages.eventsIntro && (
          <p className={cx('pre-line', styles.intro)}>
            {fill(settings, settings.pages.eventsIntro)}
          </p>
        )}
      </header>

      {posts && nothingOn && (
        <div className={styles.empty}>
          <p className={cx('pre-line', styles.emptyText)}>
            {fill(settings, settings.pages.eventsEmpty)}
          </p>
          {instagram && (
            <a
              href={instagram}
              target="_blank"
              rel="noopener noreferrer"
              className={cx(btn.btn, btn.secondary)}
            >
              <Icon name="instagram" size={18} />
              <span>{settings.home.instagramCta.buttonLabel}</span>
            </a>
          )}
        </div>
      )}

      {groups.live.length > 0 && (
        <section className={styles.group} aria-labelledby="live-heading">
          <h2 id="live-heading" className={styles.groupHeading}>
            <span className={styles.dot} aria-hidden="true" />
            {UI.liveNow}
          </h2>
          <ul className={styles.list}>
            {groups.live.map((p) => (
              <li key={p.id}>
                <PostCard post={p} settings={settings} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.upcoming.length > 0 && (
        <section className={styles.group} aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading" className={styles.groupHeading}>
            {UI.comingUp}
          </h2>
          <ul className={styles.list}>
            {groups.upcoming.map((p) => (
              <li key={p.id}>
                <PostCard post={p} settings={settings} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.past.length > 0 && (
        <details className={styles.past}>
          <summary className={styles.pastSummary}>
            <h2 className={styles.pastHeading}>{UI.past}</h2>
            <span className={styles.count}>{groups.past.length}</span>
          </summary>
          <ul className={styles.list}>
            {groups.past.map((p) => (
              <li key={p.id}>
                <PostCard post={p} settings={settings} now={now} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
