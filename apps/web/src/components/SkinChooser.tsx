import { useId, useRef } from 'react';
import { CATEGORY_META, type CategoryId, type SettingsDoc } from '@vichitra/shared';
import { visibleCategories } from '@/lib/copy.ts';
import { cx } from '@/lib/cx.ts';
import { reskin } from '@/theme/theme.ts';
import styles from './SkinChooser.module.css';

/**
 * "Choose your skin": a native radio group (arrow keys, Space, screen readers all work
 * for free). Choosing re-skins the whole page with an ink-bloom from the tapped option.
 */
export function SkinChooser({ settings, active }: { settings: SettingsDoc; active: CategoryId }) {
  const name = useId();
  const options = useRef(new Map<CategoryId, HTMLElement>());
  const legend = settings.home.hero.chooserLabel || settings.home.brandMessage.heading;

  return (
    <fieldset className={styles.fieldset}>
      <legend className={cx(styles.legend, !legend && 'visually-hidden')}>
        {legend || settings.brand.name}
      </legend>
      <div className={styles.options}>
        {visibleCategories(settings).map((c) => (
          <label
            key={c.id}
            className={styles.option}
            data-theme={c.id}
            ref={(el) => {
              if (el) options.current.set(c.id, el);
              else options.current.delete(c.id);
            }}
          >
            <input
              type="radio"
              name={name}
              value={c.id}
              checked={active === c.id}
              onChange={() => reskin(c.id, options.current.get(c.id) ?? null)}
              className={styles.input}
            />
            <span className={styles.swatch} aria-hidden="true">
              <span className="deva">{CATEGORY_META[c.id].devanagari}</span>
            </span>
            <span className={styles.text}>
              <span className={styles.name}>{c.name}</span>
              {c.meaning && <span className={styles.meaning}>{c.meaning}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
