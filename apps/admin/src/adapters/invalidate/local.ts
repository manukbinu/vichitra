import type { Invalidator } from './types';

/** DEV-ONLY: the devkit server has no CDN; it just logs the paths a real publish would clear. */
export function createLocalInvalidator(origin = ''): Invalidator {
  return async (paths) => {
    const res = await fetch(`${origin}/__local/invalidate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths }),
    });
    if (!res.ok) throw new Error(`Local invalidate failed (${res.status})`);
  };
}
