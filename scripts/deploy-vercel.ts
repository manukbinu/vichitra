/**
 * npm run deploy:vercel   (= tsx scripts/deploy-vercel.ts)
 *
 * Client DEMO on Vercel — not the production setup (that is AWS: `npm run deploy`).
 * Static only, no AWS, no server:
 *   web:   the normal build + the content and media from .local-content/.
 *   admin: built with VITE_ADMIN_DEMO=true (browser-only demo mode: one-click sign-in,
 *          edits stay in the viewer's browser) + the same content and a demo /config.json.
 * Project names and *.vercel.app aliases come from infra/config/vercel-demo.json.
 * Each app is staged in .vercel-demo/<app>/ (git-ignored), which also keeps the Vercel
 * project link between runs. Needs the Vercel CLI installed and `vercel login` done.
 */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { AdminRuntimeConfig, serializeJson } from '@vichitra/shared';
import { oneOf, parseCli } from './lib/args.ts';
import { fail, log, run } from './lib/log.ts';
import { APP_PACKAGES, INFRA_DIR, REPO_ROOT, distDir, type AppName } from './lib/paths.ts';
import { runNpm } from './lib/proc.ts';

const USAGE = `
Usage: npm run deploy:vercel [-- options]

  --app         web | admin | both (default both)
  --skip-build  deploy the existing builds as they are
`;

interface VercelTarget {
  project: string;
  alias: string;
}
type VercelConfig = Record<AppName, VercelTarget>;

const STAGE_ROOT = join(REPO_ROOT, '.vercel-demo');
const CONTENT_DIR = join(REPO_ROOT, '.local-content');
const DEPLOY_ATTEMPTS = 3;

function readConfig(): VercelConfig {
  const path = join(INFRA_DIR, 'config', 'vercel-demo.json');
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<VercelConfig>;
  for (const app of ['web', 'admin'] as const) {
    const t = raw[app];
    if (!t?.project || !t.alias?.endsWith('.vercel.app'))
      fail(`${path}: "${app}" needs a "project" and an "alias" ending in .vercel.app`);
  }
  return raw as VercelConfig;
}

/** The Vercel CLI's JS entry (run with node, no shell), found next to a global npm bin on PATH. */
function vercelCli(): string {
  const fromEnv = process.env.VERCEL_CLI;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  for (const dir of (process.env.PATH ?? '').split(delimiter).filter(Boolean)) {
    for (const candidate of [
      join(dir, 'node_modules', 'vercel', 'dist', 'vc.js'), // Windows global npm layout
      join(dir, '..', 'lib', 'node_modules', 'vercel', 'dist', 'vc.js'), // Unix layout
    ])
      if (existsSync(candidate)) return candidate;
  }
  return fail(
    'Vercel CLI not found. Install it (`npm i -g vercel`) or set VERCEL_CLI=<path to vc.js>.',
  );
}

/** Run the Vercel CLI in `cwd`; stdout is captured (and echoed), stderr goes to the terminal. */
function vercel(args: readonly string[], cwd: string): Promise<{ code: number; out: string }> {
  log.dim(`vercel ${args.join(' ')}`);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [vercelCli(), ...args], {
      cwd,
      stdio: ['inherit', 'pipe', 'inherit'],
      shell: false,
    });
    let out = '';
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
      process.stdout.write(chunk);
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => resolve({ code: signal ? 1 : (code ?? 1), out }));
  });
}

async function vercelOrFail(args: readonly string[], cwd: string): Promise<string> {
  const { code, out } = await vercel(args, cwd);
  if (code !== 0) fail(`vercel ${args.slice(0, 2).join(' ')} failed (exit code ${code}).`);
  return out;
}

const escapeRe = (s: string) => s.replace(/[.]/g, '\\.');

/** Static hosting config: no build on Vercel, SPA fallback, no-cache content, noindex. */
function vercelJson(noCacheFiles: string[]): string {
  const files = noCacheFiles.map(escapeRe);
  return serializeJson({
    buildCommand: '',
    installCommand: '',
    framework: null,
    outputDirectory: 'public',
    trailingSlash: false,
    headers: [
      {
        source: `/(${['content/.*', ...files].join('|')})`,
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
      {
        source: '/assets/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      // A demo: keep it out of search engines.
      { source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
    ],
    // Client routes fall back to the app (existing files are served first).
    rewrites: [
      {
        source: `/((?!${['assets/', 'content/', 'media/', ...files].join('|')}).*)`,
        destination: '/index.html',
      },
    ],
  });
}

/** Fresh .vercel-demo/<app>/public (the .vercel/ project link next to it is kept). */
function stageDir(app: AppName): { root: string; publicDir: string } {
  const root = join(STAGE_ROOT, app);
  const publicDir = join(root, 'public');
  rmSync(publicDir, { recursive: true, force: true });
  mkdirSync(publicDir, { recursive: true });
  return { root, publicDir };
}

function copyContent(publicDir: string): void {
  for (const dir of ['content', 'media'])
    cpSync(join(CONTENT_DIR, dir), join(publicDir, dir), { recursive: true });
}

async function stageWeb(skipBuild: boolean): Promise<string> {
  if (!skipBuild) {
    log.step(`Building ${APP_PACKAGES.web}`);
    await runNpm(['run', 'build', '-w', APP_PACKAGES.web]);
  }
  if (!existsSync(join(distDir('web'), 'index.html')))
    fail('apps/web/dist is missing: run without --skip-build.');
  const { root, publicDir } = stageDir('web');
  cpSync(distDir('web'), publicDir, { recursive: true });
  copyContent(publicDir);
  writeFileSync(join(root, 'vercel.json'), vercelJson([]));
  return root;
}

async function stageAdmin(siteUrl: string, skipBuild: boolean): Promise<string> {
  // Built into its own folder so apps/admin/dist keeps the normal (AWS) build.
  const demoDist = join(STAGE_ROOT, 'admin-dist');
  if (!skipBuild || !existsSync(join(demoDist, 'index.html'))) {
    log.step(`Building ${APP_PACKAGES.admin} in demo mode`);
    await runNpm(
      ['run', 'build', '-w', APP_PACKAGES.admin, '--', '--outDir', demoDist, '--emptyOutDir'],
      { VITE_ADMIN_DEMO: 'true' },
    );
  }
  const { root, publicDir } = stageDir('admin');
  cpSync(demoDist, publicDir, { recursive: true });
  copyContent(publicDir);
  const config = AdminRuntimeConfig.parse({
    schemaVersion: 1,
    mode: 'demo',
    region: '',
    userPoolId: '',
    userPoolClientId: '',
    identityPoolId: '',
    contentBucket: '',
    siteDistributionId: '',
    siteUrl,
  });
  writeFileSync(join(publicDir, 'config.json'), serializeJson(config));
  writeFileSync(join(root, 'vercel.json'), vercelJson(['config.json']));
  return root;
}

async function deploy(app: AppName, root: string, target: VercelTarget): Promise<void> {
  log.step(`Deploying ${app} to Vercel (${target.project})`);
  if (!existsSync(join(root, '.vercel', 'project.json'))) {
    await vercelOrFail(['link', '--yes', '--project', target.project], root);
    // New Vercel projects require a Vercel login to view; the demo link must open for the client.
    await vercelOrFail(
      ['project', 'protection', 'disable', target.project, '--sso', '--non-interactive'],
      root,
    );
  }
  let url: string | undefined;
  for (let attempt = 1; attempt <= DEPLOY_ATTEMPTS && !url; attempt++) {
    const { code, out } = await vercel(['deploy', '--prod', '--yes'], root);
    url = code === 0 ? out.match(/https:\/\/[a-z0-9-]+\.vercel\.app/)?.[0] : undefined;
    if (!url && attempt < DEPLOY_ATTEMPTS) log.warn(`Deploy attempt ${attempt} failed; retrying.`);
  }
  if (!url) fail(`Deploying ${app} failed ${DEPLOY_ATTEMPTS} times.`);
  await vercelOrFail(['alias', 'set', url, target.alias], root);
  log.ok(`${app}: https://${target.alias}  (${url})`);
}

run(async () => {
  const args = parseCli(USAGE, {
    app: { type: 'string', default: 'both' },
    'skip-build': { type: 'boolean', default: false },
  });
  const which = oneOf('app', args.app, ['web', 'admin', 'both'] as const);
  const skipBuild = args['skip-build'];
  const config = readConfig();
  if (!existsSync(join(CONTENT_DIR, 'content', 'settings.json')))
    fail('.local-content/ is empty: run `npm run seed:demo` (or `npm run dev` once) first.');

  if (which !== 'admin') await deploy('web', await stageWeb(skipBuild), config.web);
  if (which !== 'web')
    await deploy('admin', await stageAdmin(`https://${config.web.alias}`, skipBuild), config.admin);
});
