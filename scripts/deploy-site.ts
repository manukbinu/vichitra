/**
 * npm run deploy:web   (= tsx scripts/deploy-site.ts --app web)
 * npm run deploy:admin (= tsx scripts/deploy-site.ts --app admin)
 *
 * Builds (when needed) and uploads one app to its private S3 bucket, then invalidates
 * its CloudFront distribution. Nothing is deleted unless --prune is given.
 *
 * web:   per-route HTML shells, robots.txt and sitemap.xml are rendered from the LIVE
 *        content/settings.json (fallback: the bundled seed) by apps/web/scripts/shells.ts.
 *        No domain yet → noindex + "Disallow: /".
 * admin: dist/config.json (AdminRuntimeConfig, mode "aws") is written from the stack
 *        outputs, so attaching a domain never needs a rebuild.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GetObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import {
  AdminRuntimeConfig,
  DOC_KEYS,
  SHELL_ROUTES,
  parseDoc,
  serializeJson,
  type SettingsDoc,
} from '@vichitra/shared';
import { seedDocs } from '@vichitra/shared/seed';
import { STAGE_OPTION, oneOf, parseCli } from './lib/args.ts';
import { awsClients, invalidate, isNotFound } from './lib/aws.ts';
import { expectedSiteUrl, infraConfig, type InfraConfig } from './lib/config.ts';
import { fail, log, run } from './lib/log.ts';
import { APP_PACKAGES, distDir, type AppName } from './lib/paths.ts';
import { runNpm } from './lib/proc.ts';
import { planUpload, readDirFiles, syncToBucket } from './lib/s3-upload.ts';
import { getStackOutputs, type StackOutputs } from './lib/stack-outputs.ts';

const USAGE = `
Usage: npm run deploy:web   [-- options]
       npm run deploy:admin [-- options]

  --build     rebuild even if dist/ exists (default: build only when dist/ is missing)
  --prune     delete assets/** that are no longer built and older than 30 days
  --force     re-upload files even when unchanged
  --dry-run   show what would be uploaded; change nothing in AWS
  --wait      wait until the CloudFront invalidation has finished
  --stage     infra/config/<stage>.json to use (default prod)
`;

interface Context {
  app: AppName;
  config: InfraConfig;
  outputs: StackOutputs;
  s3: S3Client;
  dryRun: boolean;
}

async function ensureBuild(app: AppName, force: boolean): Promise<string> {
  const dist = distDir(app);
  if (force || !existsSync(join(dist, 'index.html'))) {
    log.step(`Building ${APP_PACKAGES[app]}`);
    await runNpm(['run', 'build', '-w', APP_PACKAGES[app]]);
  } else log.info(`Using the existing build in ${dist} (pass --build to rebuild).`);
  if (!existsSync(join(dist, 'index.html'))) fail(`${dist}/index.html is missing after the build.`);
  return dist;
}

/** Live settings.json from the content bucket; the bundled seed if it is missing or invalid. */
async function liveSettings(ctx: Context): Promise<SettingsDoc> {
  try {
    const res = await ctx.s3.send(
      new GetObjectCommand({ Bucket: ctx.outputs.ContentBucketName, Key: DOC_KEYS.settings }),
    );
    const settings = parseDoc('settings', JSON.parse((await res.Body?.transformToString()) ?? ''));
    log.ok(`Rendering shells from the live ${DOC_KEYS.settings} (updated ${settings.updatedAt})`);
    return settings;
  } catch (e) {
    if (isNotFound(e))
      log.warn(
        `${DOC_KEYS.settings} does not exist yet (run \`npm run deploy:seed\`); using the seed.`,
      );
    else
      log.warn(
        `Could not use the live ${DOC_KEYS.settings} (${(e as Error).message}); using the seed.`,
      );
    return seedDocs().settings;
  }
}

async function webFiles(ctx: Context, dist: string): Promise<Map<string, Uint8Array | string>> {
  // Loaded only for the web app; written by the web workspace (contract in docs/IMPLEMENTATION-PLAN.md).
  const { renderRouteShells, renderSeoFiles } = await import('../apps/web/scripts/shells.ts');
  const files = new Map<string, Uint8Array | string>(readDirFiles(dist));
  const siteUrl = expectedSiteUrl(ctx.config, ctx.outputs.SiteUrl);
  const indexable = ctx.config.domain.enabled;
  const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8');

  log.step(`Rendering route shells for ${siteUrl}${indexable ? '' : ' (noindex: no domain yet)'}`);
  const settings = await liveSettings(ctx);
  const shells: Record<string, string> = renderRouteShells({
    indexHtml,
    settings,
    siteUrl,
    indexable,
  });
  const seo: Record<string, string> = renderSeoFiles({ siteUrl, indexable });
  const expected = ['index.html', '404.html', ...SHELL_ROUTES.map((r) => `${r}/index.html`)];
  const missing = expected.filter((key) => !(key in shells));
  if (missing.length) fail(`renderRouteShells did not produce: ${missing.join(', ')}`);
  for (const [key, html] of Object.entries(shells)) files.set(key, html);
  for (const [key, text] of Object.entries(seo)) files.set(key, text);
  log.ok(`${Object.keys(shells).length} HTML shells + robots.txt + sitemap.xml`);
  return files;
}

async function adminFiles(ctx: Context, dist: string): Promise<Map<string, Uint8Array | string>> {
  const configPath = join(dist, 'config.json');
  if (existsSync(configPath)) {
    let mode: unknown;
    try {
      mode = (JSON.parse(readFileSync(configPath, 'utf8')) as { mode?: unknown }).mode;
    } catch {
      mode = 'unreadable';
    }
    // A local-mode config in the build means dev settings leaked into dist (e.g. via public/).
    if (mode !== 'aws')
      fail(
        `${configPath} has mode "${String(mode)}". Refusing to deploy a local/dev admin config: remove ` +
          'config.json from apps/admin/public (if present), delete dist/ and run again with --build.',
      );
  }

  const runtime = AdminRuntimeConfig.parse({
    schemaVersion: 1,
    mode: 'aws',
    region: ctx.outputs.Region,
    userPoolId: ctx.outputs.UserPoolId,
    userPoolClientId: ctx.outputs.UserPoolClientId,
    identityPoolId: ctx.outputs.IdentityPoolId,
    contentBucket: ctx.outputs.ContentBucketName,
    siteDistributionId: ctx.outputs.SiteDistributionId,
    siteUrl: expectedSiteUrl(ctx.config, ctx.outputs.SiteUrl),
  });
  const json = serializeJson(runtime);
  if (ctx.dryRun) log.info(`[dry-run] would write ${configPath}:\n${json}`);
  else {
    writeFileSync(configPath, json);
    log.ok(`Wrote ${configPath} (site ${runtime.siteUrl})`);
  }
  const files = new Map<string, Uint8Array | string>(readDirFiles(dist));
  files.set('config.json', json);
  return files;
}

run(async () => {
  const args = parseCli(USAGE, {
    ...STAGE_OPTION,
    app: { type: 'string' },
    build: { type: 'boolean', default: false },
    prune: { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    wait: { type: 'boolean', default: false },
  });
  const app = oneOf('app', args.app, ['web', 'admin'] as const);
  const config = infraConfig(args.stage);
  const clients = awsClients(config);
  const outputs = await getStackOutputs(clients.cloudFormation, config);
  const dryRun = args['dry-run'];
  const ctx: Context = { app, config, outputs, s3: clients.s3, dryRun };

  const siteUrl = expectedSiteUrl(config, outputs.SiteUrl);
  if (siteUrl !== outputs.SiteUrl)
    log.warn(
      `Stack SiteUrl is ${outputs.SiteUrl} but config expects ${siteUrl}. Run \`npm run deploy:infra\` first.`,
    );

  const dist = await ensureBuild(app, args.build);
  const files = app === 'web' ? await webFiles(ctx, dist) : await adminFiles(ctx, dist);

  const bucket = app === 'web' ? outputs.SiteBucketName : outputs.AdminBucketName;
  const distributionId = app === 'web' ? outputs.SiteDistributionId : outputs.AdminDistributionId;
  log.step(`Uploading ${app} (${files.size} files)${dryRun ? ' — dry run' : ''}`);
  const result = await syncToBucket(clients.s3, bucket, planUpload(files), {
    dryRun,
    force: args.force,
    prune: args.prune,
  });

  if (dryRun) return log.ok('Dry run complete: nothing was changed.');
  // Always invalidate (one path; the first 1,000/month are free): a previous run may have
  // uploaded files and stopped before invalidating.
  await invalidate(clients.cloudFront, distributionId, ['/*'], { wait: args.wait });
  log.step(
    `Done (${result.uploaded} uploaded, ${result.skipped} unchanged, ${result.pruned} pruned)`,
  );
  log.ok(app === 'web' ? `Website: ${siteUrl}` : `Admin portal: ${outputs.AdminUrl}`);
});
