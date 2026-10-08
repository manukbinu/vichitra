/** Cache-Control values. One place, used by deploy scripts, the admin and infra tests. */
export const CACHE_CONTROL = {
  /** Hashed build assets and media (keys are never reused). */
  immutable: 'public, max-age=31536000, immutable',
  /** HTML shells, admin config.json, robots.txt, sitemap.xml. */
  html: 'no-cache',
  /** settings/gallery/posts JSON written by the admin. Edge caches 60s; admin also invalidates. */
  contentJson: 'public, max-age=0, s-maxage=60',
  /** Unhashed public files (favicon, og images, fonts copied as-is). */
  unhashed: 'public, max-age=3600',
} as const;
