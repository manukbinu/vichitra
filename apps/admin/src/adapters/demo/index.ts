import type { AdminRuntimeConfig } from '@vichitra/shared';
import { LocalAuth } from '../auth/local';
import type { Adapters } from '../types';
import { DemoContentStore } from './store';

/**
 * DEMO-ONLY adapter set for the hosted client preview: one-click sign-in, content kept in
 * this browser (see DemoContentStore). Imported from createAdapters() only when the build
 * sets VITE_ADMIN_DEMO=true, so the real production build never contains it.
 */
export async function createDemoAdapters(config: AdminRuntimeConfig): Promise<Adapters> {
  return {
    config,
    auth: new LocalAuth(),
    store: await DemoContentStore.create(),
    invalidate: async () => {},
    dev: {
      banner: 'DEMO — changes are saved only in this browser and do not change the live website.',
      signInLabel: 'Sign in to the demo',
    },
  };
}
