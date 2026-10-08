import type { AdminRuntimeConfig } from '@vichitra/shared';
import { LocalAuth } from './auth/local';
import { createLocalInvalidator } from './invalidate/local';
import { DevServerContentStore } from './store/devServer';
import type { Adapters } from './types';

/**
 * DEV-ONLY adapter set: no AWS at all. Content is read and written through the devkit
 * file server (.local-content/ in the repo). Imported dynamically from createAdapters()
 * behind `import.meta.env.DEV`, so production bundles never contain it.
 */
export function createLocalAdapters(config: AdminRuntimeConfig): Adapters {
  return {
    config,
    auth: new LocalAuth(),
    store: new DevServerContentStore(),
    invalidate: createLocalInvalidator(),
    dev: {
      banner: 'LOCAL MODE — changes are saved to .local-content on this computer, not to AWS.',
      signInLabel: 'Sign in (local mode)',
    },
  };
}
