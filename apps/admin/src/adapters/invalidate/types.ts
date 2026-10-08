/**
 * Asks the CDN to drop cached copies so a save is visible on the public site at once.
 * Paths are CloudFront patterns such as '/content/*' or '/media/designs/20261008-abc/*'.
 */
export type Invalidator = (paths: string[]) => Promise<void>;
