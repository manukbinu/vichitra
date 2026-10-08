/**
 * @vichitra/shared — the single contract between the public site, the admin portal,
 * infra and scripts. Pure TypeScript: no React, no DOM-only APIs, no AWS SDK.
 * There is no database: content = 3 JSON files + images (see paths.ts).
 */
export * from './categories.ts';
export * from './paths.ts';
export * from './cache.ts';
export * from './links.ts';
export * from './schema/index.ts';
export * from './time/ist.ts';
export * from './posts/status.ts';
export * from './contact/whatsapp.ts';
export * from './images/index.ts';
export * from './copy/index.ts';
export * from './storage/index.ts';
