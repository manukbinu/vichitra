/**
 * Post-build step (`npm run build -w @vichitra/web`): writes the per-route shells,
 * robots.txt and (when a site URL is known) sitemap.xml into apps/web/dist.
 * Local builds are never indexable and have no canonical URL; the deploy script calls
 * renderRouteShells() again with the real site URL and the live settings.json.
 *
 * Settings: .local-content/content/settings.json (the devkit's local store) if present
 * and valid, otherwise the bundled production seed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeParseDoc, type SettingsDoc } from '@vichitra/shared';
import { seedDocs } from '@vichitra/shared/seed';
import { renderRouteShells, renderSeoFiles } from './shells.ts';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, '..', 'dist');
const localSettings = join(here, '..', '..', '..', '.local-content', 'content', 'settings.json');

function loadSettings(): { settings: SettingsDoc; source: string } {
  if (existsSync(localSettings)) {
    try {
      const parsed = safeParseDoc(
        'settings',
        JSON.parse(readFileSync(localSettings, 'utf8')) as unknown,
      );
      if (parsed.success) return { settings: parsed.data, source: '.local-content' };
      console.warn(
        `build-shells: ${localSettings} is invalid, using the seed (${parsed.error.message})`,
      );
    } catch (e) {
      console.warn(`build-shells: could not read ${localSettings}, using the seed (${String(e)})`);
    }
  }
  return { settings: seedDocs().settings, source: 'seed' };
}

const indexPath = join(dist, 'index.html');
if (!existsSync(indexPath)) {
  console.error('build-shells: dist/index.html not found — run `vite build` first.');
  process.exit(1);
}

const { settings, source } = loadSettings();
const opts = { siteUrl: null, indexable: false };
const files: Record<string, string> = {
  ...renderRouteShells({ indexHtml: readFileSync(indexPath, 'utf8'), settings, ...opts }),
  ...renderSeoFiles(opts),
};

let written = 0;
for (const [name, content] of Object.entries(files)) {
  if (!content) continue; // sitemap.xml needs a site URL
  const target = join(dist, name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  written++;
}
console.log(`build-shells: wrote ${written} files to dist (settings from ${source}, noindex)`);
