import {
  POST_TYPE_LABEL,
  effectiveEndMs,
  formatIstRange,
  getPostStatus,
  mapsSearchUrl,
  relativeTime,
  safeHref,
  type Post,
  type SettingsDoc,
} from '@vichitra/shared';
import { postCta } from '@/lib/postCta.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import btn from './Button.module.css';
import { CopyCode } from './CopyCode.tsx';
import { Icon } from './Icon.tsx';
import { Picture } from './Picture.tsx';
import { SmartLink } from './SmartLink.tsx';
import styles from './PostCard.module.css';

/** "Starts in 3 days" / "Ends tomorrow" / "Ended 2 days ago" — IST-aware, device clock. */
function timing(post: Post, now: Date): string | null {
  const status = getPostStatus(post, now);
  if (status === 'upcoming' && post.startAt)
    return `${UI.starts} ${relativeTime(post.startAt, now)}`;
  const end = effectiveEndMs(post);
  if (end === null) return null;
  const endIso = new Date(end).toISOString();
  if (status === 'live') return `${UI.ends} ${relativeTime(endIso, now)}`;
  if (status === 'expired') return `${UI.ended} ${relativeTime(endIso, now)}`;
  return null;
}

/**
 * One event / announcement / offer / discount. Plain text only (pre-line); every admin
 * link passes safeHref() again here.
 */
export function PostCard({
  post,
  settings,
  now,
  compact = false,
  headingLevel = 3,
}: {
  post: Post;
  settings: SettingsDoc;
  now: Date;
  compact?: boolean;
  headingLevel?: 2 | 3;
}) {
  const status = getPostStatus(post, now);
  const when = formatIstRange(post.startAt, post.endAt, post.allDay, now);
  const relative = timing(post, now);
  const cta = status === 'expired' ? null : postCta(settings, post, now);
  const venueHref = post.venue
    ? (safeHref(post.venue.mapsUrl) ??
      (post.venue.address ? mapsSearchUrl(post.venue.address) : null))
    : null;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';

  return (
    <article
      id={post.id}
      className={cx(styles.card, compact && styles.compact)}
      data-status={status}
    >
      {post.image && !compact && (
        <Picture
          asset={post.image}
          alt={post.imageAlt}
          sizes="(min-width: 64rem) 40rem, 100vw"
          className={styles.image}
        />
      )}
      <div className={styles.body}>
        <p className={styles.badges}>
          <span className={styles.type}>{POST_TYPE_LABEL[post.type]}</span>
          {status === 'live' && <span className={styles.live}>{UI.liveNow}</span>}
          {post.discountLabel && <span className={styles.discount}>{post.discountLabel}</span>}
        </p>
        <Heading className={styles.title}>{post.title}</Heading>
        {(when || relative) && (
          <p className={styles.when}>
            <Icon name="calendar" size={16} />
            <span>
              {when}
              {when && relative && <span aria-hidden="true"> · </span>}
              {relative && <span className={styles.relative}>{relative}</span>}
            </span>
          </p>
        )}
        {post.summary && <p className={cx('pre-line', styles.summary)}>{post.summary}</p>}
        {!compact && post.body && <p className={cx('pre-line', styles.text)}>{post.body}</p>}
        {!compact && post.venue && (post.venue.name || post.venue.address) && (
          <p className={styles.venue}>
            <Icon name="pin" size={16} />
            <span>
              <span className="visually-hidden">{UI.venue}: </span>
              {[post.venue.name, post.venue.address].filter(Boolean).join(', ')}
              {venueHref && (
                <>
                  {' · '}
                  <a href={venueHref} target="_blank" rel="noopener noreferrer">
                    {UI.directions}
                  </a>
                </>
              )}
            </span>
          </p>
        )}
        {!compact && post.couponCode && status !== 'expired' && <CopyCode code={post.couponCode} />}
        {!compact && post.terms && <p className={cx('pre-line', styles.terms)}>{post.terms}</p>}
        {cta && (
          <SmartLink
            href={cta.href}
            className={cx(
              btn.btn,
              cta.kind === 'whatsapp' ? btn.whatsapp : btn.secondary,
              compact ? btn.small : undefined,
              styles.cta,
            )}
          >
            {cta.kind === 'whatsapp' && <Icon name="whatsapp" size={18} />}
            {cta.kind === 'call' && <Icon name="phone" size={18} />}
            <span>{cta.label}</span>
            {cta.kind === 'link' && <Icon name="arrow" size={16} />}
          </SmartLink>
        )}
      </div>
    </article>
  );
}
