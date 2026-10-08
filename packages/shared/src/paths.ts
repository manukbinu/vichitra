/**
 * Single source of truth for where content lives. There is NO database: the whole
 * site is three JSON files plus image files in one S3 bucket (or .local-content/
 * during development). Imported by infra, admin, web and scripts.
 */
export const CONTENT_PREFIX = 'content/';
export const MEDIA_PREFIX = 'media/';

export const DOC_KEYS = {
  settings: 'content/settings.json',
  gallery: 'content/gallery.json',
  posts: 'content/posts.json',
} as const;

export type DocKind = keyof typeof DOC_KEYS;
export const DOC_KINDS = Object.keys(DOC_KEYS) as DocKind[];

export const MEDIA_KINDS = ['designs', 'posts', 'brand', 'site'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Public URL paths (same origin as the site — no CORS for visitors). */
export const docUrl = (kind: DocKind) => `/${DOC_KEYS[kind]}`;

/** Routes that get their own prerendered HTML shell (OG tags for WhatsApp previews). */
export const SHELL_ROUTES = ['agni', 'chandra', 'kaal', 'events', 'contact'] as const;
export type ShellRoute = (typeof SHELL_ROUTES)[number];
export const PUBLIC_ROUTES = ['/', ...SHELL_ROUTES.map((r) => `/${r}`)] as const;

/** CloudFront invalidation paths used by the admin after saves / deletes. */
export const CONTENT_INVALIDATION_PATH = '/content/*';
export const mediaInvalidationPath = (assetPath: string) => `/${assetPath}/*`;
