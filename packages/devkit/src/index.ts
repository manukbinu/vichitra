/** Dev-only tooling. Never imported by production code (ESLint enforces this for apps/web). */
export { vichitraLocal, type VichitraLocalOptions } from './plugin.ts';
export { LocalFileStore, REPO_ROOT, localContentDir, resolveKey, md5Etag } from './local-store.ts';
export { resetLocalContent, ensureLocalContent, type ResetOptions } from './seed.ts';
export { placeholderPng, encodePng } from './placeholder-png.ts';
