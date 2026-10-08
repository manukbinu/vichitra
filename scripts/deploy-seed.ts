/**
 * npm run deploy:seed [-- --stage prod] [--dry-run]
 *
 * Uploads the production seed (settings/gallery/posts JSON) to the content bucket
 * with If-None-Match: * — create-only. It NEVER overwrites a document the owner has
 * already edited; existing files are reported and left alone.
 */
import { PutObjectCommand } from '@aws-sdk/client-s3';
import {
  CACHE_CONTROL,
  CONTENT_INVALIDATION_PATH,
  DOC_KEYS,
  DOC_KINDS,
  serializeJson,
} from '@vichitra/shared';
import { seedDocs } from '@vichitra/shared/seed';
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { awsClients, invalidate, isPreconditionFailed } from './lib/aws.ts';
import { infraConfig } from './lib/config.ts';
import { log, run } from './lib/log.ts';
import { getStackOutputs } from './lib/stack-outputs.ts';

const USAGE = `
Usage: npm run deploy:seed [-- --dry-run] [--stage prod]

Creates content/settings.json, gallery.json and posts.json from the production seed
when they do not exist yet. Existing documents are never overwritten.
`;

run(async () => {
  const args = parseCli(USAGE, { ...STAGE_OPTION, 'dry-run': { type: 'boolean', default: false } });
  const config = infraConfig(args.stage);
  const clients = awsClients(config);
  const outputs = await getStackOutputs(clients.cloudFormation, config);
  const docs = seedDocs();
  const bucket = outputs.ContentBucketName;

  log.step(`Seeding s3://${bucket}`);
  const created: string[] = [];
  const existed: string[] = [];
  for (const kind of DOC_KINDS) {
    const key = DOC_KEYS[kind];
    if (args['dry-run']) {
      log.dim(`[dry-run] would create ${key} if missing`);
      continue;
    }
    try {
      await clients.s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: serializeJson(docs[kind]),
          ContentType: 'application/json; charset=utf-8',
          CacheControl: CACHE_CONTROL.contentJson,
          IfNoneMatch: '*',
        }),
      );
      created.push(key);
      log.ok(`created ${key}`);
    } catch (e) {
      if (!isPreconditionFailed(e)) throw e;
      existed.push(key);
      log.info(`${key} already exists — kept as is`);
    }
  }

  if (created.length)
    await invalidate(clients.cloudFront, outputs.SiteDistributionId, [CONTENT_INVALIDATION_PATH]);
  log.step('Done');
  log.info(`${created.length} created, ${existed.length} already existed (never overwritten).`);
  if (existed.length) log.dim('To roll a document back, use `npm run content:restore`.');
});
