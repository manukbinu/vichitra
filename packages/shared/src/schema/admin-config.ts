import { z } from 'zod';

/**
 * /config.json fetched by the admin app at boot. Written by `npm run deploy:admin`
 * from the CloudFormation stack outputs (or served by devkit in local mode).
 * All values are public identifiers — no secrets.
 */
export const AdminRuntimeConfig = z
  .object({
    schemaVersion: z.literal(1),
    /** 'demo' = hosted browser-only client preview (admin built with VITE_ADMIN_DEMO=true). */
    mode: z.enum(['aws', 'local', 'demo']),
    region: z.string(),
    userPoolId: z.string(),
    userPoolClientId: z.string(),
    identityPoolId: z.string(),
    contentBucket: z.string(),
    siteDistributionId: z.string(),
    /** Public website origin, e.g. https://d123.cloudfront.net or https://vichitraink.com */
    siteUrl: z.url(),
  })
  .superRefine((c, ctx) => {
    if (c.mode !== 'aws') return;
    for (const key of [
      'region',
      'userPoolId',
      'userPoolClientId',
      'identityPoolId',
      'contentBucket',
      'siteDistributionId',
    ] as const) {
      if (!c[key]) ctx.addIssue({ code: 'custom', message: `${key} is required`, path: [key] });
    }
  });

export type AdminRuntimeConfig = z.infer<typeof AdminRuntimeConfig>;
