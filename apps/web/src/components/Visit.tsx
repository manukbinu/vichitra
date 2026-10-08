import { useState } from 'react';
import { DAYS, isMapEmbedUrl, mapsSearchUrl, safeHref, type SettingsDoc } from '@vichitra/shared';
import { visibleAddress } from '@/lib/address.ts';
import { fill } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { UI } from '@/lib/ui.ts';
import btn from './Button.module.css';
import { Icon } from './Icon.tsx';
import styles from './Visit.module.css';

const dayName = new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' });
/** 2024-01-01 was a Monday: DAYS[i] → that weekday's localised name. */
const DAY_LABELS = DAYS.map((_, i) => dayName.format(new Date(Date.UTC(2024, 0, 1 + i))));

function to12h(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, '0')} ${suffix}` : `${hour} ${suffix}`;
}

/** Click-to-load map: no Google request (or cookies) until the visitor asks for it. */
function MapFacade({ embedUrl, mapsHref }: { embedUrl: string | null; mapsHref: string | null }) {
  const [loaded, setLoaded] = useState(false);
  if (embedUrl && loaded) {
    return (
      <iframe
        className={styles.map}
        src={embedUrl}
        title={UI.mapTitle}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
      />
    );
  }
  return (
    <div className={styles.facade}>
      <Icon name="pin" size={28} />
      <div className={styles.facadeActions}>
        {embedUrl && (
          <button
            type="button"
            className={cx(btn.btn, btn.secondary, btn.small)}
            onClick={() => setLoaded(true)}
          >
            {UI.showMap}
          </button>
        )}
        {mapsHref && (
          <a
            href={mapsHref}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(btn.btn, btn.ghost, btn.small)}
          >
            <span>{UI.openInMaps}</span>
            <Icon name="arrow" size={16} />
          </a>
        )}
      </div>
      {embedUrl && <p className={styles.mapNote}>{UI.mapNote}</p>}
    </div>
  );
}

/**
 * Visit block (Home + Contact). Address, map and hours stay hidden until the owner
 * confirms them (contact.address.showOnSite / contact.hoursShowOnSite).
 */
export function Visit({
  settings,
  headingLevel = 2,
}: {
  settings: SettingsDoc;
  headingLevel?: 2 | 3;
}) {
  const { contact, home } = settings;
  const address = visibleAddress(settings);
  const embedUrl =
    address && contact.mapEmbedUrl && isMapEmbedUrl(contact.mapEmbedUrl)
      ? contact.mapEmbedUrl
      : null;
  const mapsHref = address
    ? (safeHref(contact.mapsUrl) ?? mapsSearchUrl(address.join(', ')))
    : null;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';

  return (
    <div className={styles.visit}>
      <div className={styles.copy}>
        {home.visit.heading && (
          <Heading className={styles.heading}>{fill(settings, home.visit.heading)}</Heading>
        )}
        {home.visit.body && (
          <p className={cx('pre-line', styles.body)}>{fill(settings, home.visit.body)}</p>
        )}

        {address && (
          <div className={styles.block}>
            <p className={styles.label}>{UI.address}</p>
            <address className={styles.address}>
              {address.map((line, i) => (
                <span key={i}>{line}</span>
              ))}
            </address>
          </div>
        )}

        {contact.hoursShowOnSite && (
          <div className={styles.block}>
            <p className={styles.label}>{UI.hours}</p>
            <dl className={styles.hours}>
              {contact.hours.map((h, i) => (
                <div key={h.day} className={styles.hoursRow}>
                  <dt>{DAY_LABELS[i]}</dt>
                  <dd>{h.closed ? UI.closed : `${to12h(h.open)} – ${to12h(h.close)}`}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {contact.hoursNote && (
          <p className={cx('pre-line', styles.note)}>{fill(settings, contact.hoursNote)}</p>
        )}
      </div>

      {address && (embedUrl || mapsHref) && <MapFacade embedUrl={embedUrl} mapsHref={mapsHref} />}
    </div>
  );
}
