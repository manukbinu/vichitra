import { useState } from 'react';
import { selectAnnouncement, type PostsDoc, type SettingsDoc } from '@vichitra/shared';
import { cx } from '@/lib/cx.ts';
import { postCta } from '@/lib/postCta.ts';
import { STORAGE_KEYS, readItem, writeItem } from '@/lib/storage.ts';
import { UI } from '@/lib/ui.ts';
import { Icon } from './Icon.tsx';
import { SmartLink } from './SmartLink.tsx';
import styles from './AnnouncementBar.module.css';

function readDismissed(): string[] {
  try {
    const raw = JSON.parse(readItem('session', STORAGE_KEYS.dismissed) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The first live post flagged for the bar. Dismissal is remembered per post for the session. */
export function AnnouncementBar({
  settings,
  posts,
  now,
}: {
  settings: SettingsDoc;
  posts: PostsDoc | null;
  now: Date;
}) {
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const post = posts ? selectAnnouncement(posts.posts, now) : null;
  if (!post || dismissed.includes(post.id)) return null;
  const cta = postCta(settings, post, now);

  const dismiss = () => {
    const next = [...dismissed, post.id];
    setDismissed(next);
    writeItem('session', STORAGE_KEYS.dismissed, JSON.stringify(next));
  };

  return (
    <aside className={styles.bar} aria-label={UI.announcement}>
      <div className={cx('container', styles.inner)}>
        <p className={styles.text}>
          <strong className={styles.title}>{post.title}</strong>
          {post.summary && <span className={styles.summary}> {post.summary}</span>}
        </p>
        {cta && (
          <SmartLink href={cta.href} className={styles.cta}>
            <span>{cta.label}</span>
            <Icon name="arrow" size={16} />
          </SmartLink>
        )}
        <button type="button" className={styles.dismiss} onClick={dismiss}>
          <Icon name="close" size={16} />
          <span className="visually-hidden">{UI.dismissAnnouncement}</span>
        </button>
      </div>
    </aside>
  );
}
