import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DOC_KEYS, DOC_KINDS, serializeJson, variantKey, type DocMap } from '@vichitra/shared';
import { createDemoContent } from '@vichitra/shared/demo-seed';
import { seedDocs } from '@vichitra/shared/seed';
import { localContentDir } from './local-store.ts';
import { placeholderPng } from './placeholder-png.ts';

export interface ResetOptions {
  /** Target directory (default .local-content or $VICHITRA_CONTENT_DIR). */
  dir?: string;
  /** Use demo designs/posts + generated placeholder images instead of the empty prod seed. */
  demo?: boolean;
  /** Reference time for demo post dates (e2e passes its fixed clock). */
  now?: Date;
}

/** Wipe and re-create local content. Returns the docs written. */
export function resetLocalContent(options: ResetOptions = {}): DocMap {
  const dir = options.dir ?? localContentDir();
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  let docs: DocMap;
  if (options.demo) {
    const demo = createDemoContent(options.now ?? new Date());
    docs = { settings: demo.settings, gallery: demo.gallery, posts: demo.posts };
    demo.assets.forEach(({ asset, category }, i) => {
      for (const w of asset.widths) {
        const file = join(dir, ...variantKey(asset, w).split('/'));
        mkdirSync(dirname(file), { recursive: true });
        const h = Math.round((asset.height * w) / asset.width);
        writeFileSync(file, placeholderPng(category, w, h, i));
      }
    });
  } else {
    docs = seedDocs();
  }

  for (const kind of DOC_KINDS) {
    const file = join(dir, ...DOC_KEYS[kind].split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, serializeJson(docs[kind]));
  }
  return docs;
}

/**
 * Seed only if nothing is there yet (used when a dev server starts). First run gets the
 * DEMO content so the site looks alive; `npm run seed:reset` switches to the empty prod seed.
 */
export function ensureLocalContent(dir = localContentDir()): void {
  if (!existsSync(join(dir, ...DOC_KEYS.settings.split('/'))))
    resetLocalContent({ dir, demo: true });
}
