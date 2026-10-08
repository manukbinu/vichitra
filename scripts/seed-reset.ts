/**
 * npm run seed:reset            → .local-content/ = empty production seed
 * npm run seed:demo             → .local-content/ = demo designs/posts + placeholder images
 *   [-- --now 2026-11-15T12:00:00+05:30]  reference time for demo post dates (e2e clock)
 *   [-- --dir <path>]                     another folder (default $VICHITRA_CONTENT_DIR or .local-content)
 *
 * Local development only: wipes and re-creates the folder the devkit plugin serves.
 * Never touches AWS.
 */
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOC_KEYS } from '@vichitra/shared';
import { localContentDir, resetLocalContent } from '@vichitra/devkit';
import { parseCli } from './lib/args.ts';
import { fail, log, run } from './lib/log.ts';

const USAGE = `
Usage: npm run seed:reset [-- --dir <path>]
       npm run seed:demo  [-- --now <ISO date-time>] [--dir <path>]

  --demo   demo content with generated placeholder images (seed:demo passes this)
  --now    reference time for demo post dates, e.g. 2026-11-15T12:00:00+05:30
  --dir    target folder (default: .local-content or $VICHITRA_CONTENT_DIR)
`;

run(async () => {
  const args = parseCli(USAGE, {
    demo: { type: 'boolean', default: false },
    now: { type: 'string' },
    dir: { type: 'string' },
  });
  const now = args.now === undefined ? undefined : new Date(args.now);
  if (now && Number.isNaN(now.getTime())) fail(`--now must be an ISO date-time, got "${args.now}"`);
  if (now && !args.demo) log.warn('--now only affects demo content (add --demo).');

  const dir = args.dir ? resolve(args.dir) : localContentDir();
  // The folder is wiped first: refuse anything that is not (or not yet) a content folder.
  const allowed = (name: string) =>
    ['content', 'media', 'Thumbs.db', 'desktop.ini'].includes(name) || name.startsWith('.');
  const foreign = existsSync(dir) ? readdirSync(dir).filter((name) => !allowed(name)) : [];
  if (foreign.length)
    fail(
      `${dir} contains ${foreign.slice(0, 3).join(', ')}… — not a content folder; refusing to wipe it.`,
    );
  const docs = resetLocalContent({ dir, demo: args.demo, now });
  log.ok(`${args.demo ? 'Demo' : 'Production seed'} content written to ${dir}`);
  log.info(
    `${DOC_KEYS.gallery}: ${docs.gallery.designs.length} designs · ${DOC_KEYS.posts}: ${docs.posts.posts.length} posts`,
  );
  if (args.demo) log.dim('Demo images are labelled PLACEHOLDER and are never deployed.');
});
