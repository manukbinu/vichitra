import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo locations, resolved from this file (scripts/lib → repo root). Never from process.cwd(). */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const INFRA_DIR = join(REPO_ROOT, 'infra');
export const BACKUPS_DIR = join(REPO_ROOT, 'backups');

export type AppName = 'web' | 'admin';
export const APP_DIRS: Record<AppName, string> = {
  web: join(REPO_ROOT, 'apps', 'web'),
  admin: join(REPO_ROOT, 'apps', 'admin'),
};
export const APP_PACKAGES: Record<AppName, string> = {
  web: '@vichitra/web',
  admin: '@vichitra/admin',
};
export const distDir = (app: AppName) => join(APP_DIRS[app], 'dist');

/** S3 keys always use '/', whatever the OS path separator is. */
export function toPosixKey(relativePath: string): string {
  return relativePath
    .split(/[\\/]+/)
    .filter(Boolean)
    .join('/');
}
