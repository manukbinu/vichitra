import { useEffect, useState } from 'react';
import type { SettingsDoc } from '@vichitra/shared';
import { callHref, generalWhatsAppHref } from '@/lib/booking.ts';
import { UI } from '@/lib/ui.ts';
import { Icon } from './Icon.tsx';
import styles from './FloatingBook.module.css';

/**
 * Floating booking pill: [Call | Book on WhatsApp] on phones, a single WhatsApp pill on
 * desktop. Appears once the page's main CTA (registered through BookingTargetContext)
 * scrolls away; pages without one show it straight away. No scroll listeners.
 */
export function FloatingBook({
  settings,
  target,
}: {
  settings: SettingsDoc;
  target: Element | null;
}) {
  const [observed, setObserved] = useState<{ el: Element; visible: boolean } | null>(null);

  useEffect(() => {
    if (!target || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry) setObserved({ el: target, visible: entry.isIntersecting });
    });
    io.observe(target);
    return () => io.disconnect();
  }, [target]);

  // Until the observer reports, assume a registered CTA is on screen (no flash on load).
  const ctaOnScreen = target !== null && (observed?.el !== target || observed.visible);
  return (
    <div className={styles.dock} data-visible={ctaOnScreen ? undefined : ''}>
      <div className={styles.pill} role="group" aria-label={UI.bookOptions}>
        <a href={callHref(settings)} className={styles.call}>
          <Icon name="phone" size={19} />
          <span>{UI.call}</span>
        </a>
        <a
          href={generalWhatsAppHref(settings)}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.wa}
        >
          <Icon name="whatsapp" size={20} />
          <span>{settings.home.hero.primaryCtaLabel}</span>
        </a>
      </div>
    </div>
  );
}
