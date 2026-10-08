/** Absolute link on the public website (siteUrl comes from /config.json; never hard-coded). */
export function siteLink(siteUrl: string, path = '/'): string {
  return `${siteUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}
