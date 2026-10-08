import type { AdminRuntimeConfig, ContentStore } from '@vichitra/shared';
import type { AuthAdapter } from './auth/types';
import type { Invalidator } from './invalidate/types';

/** Everything the admin needs from the outside world. Swapped as a set: AWS or local dev. */
export interface Adapters {
  config: AdminRuntimeConfig;
  auth: AuthAdapter;
  store: ContentStore;
  invalidate: Invalidator;
  /** Present only for the dev-only local adapter set (banner + one-click sign-in). */
  dev?: { banner: string; signInLabel: string };
}
