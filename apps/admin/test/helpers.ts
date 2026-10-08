import { QueryClient } from '@tanstack/react-query';
import { DOC_KEYS, MemoryContentStore, type AdminRuntimeConfig } from '@vichitra/shared';
import { seedDocs } from '@vichitra/shared/seed';
import type { AuthAdapter } from '@/adapters/auth/types';
import { createServices } from '@/data/services';

export const TEST_CONFIG: AdminRuntimeConfig = {
  schemaVersion: 1,
  mode: 'local',
  region: '',
  userPoolId: '',
  userPoolClientId: '',
  identityPoolId: '',
  contentBucket: '',
  siteDistributionId: '',
  siteUrl: 'http://localhost:5173',
};

const fakeAuth = {
  mode: 'local',
  getCurrentUser: async () => ({ email: 'owner@example.com' }),
} as unknown as AuthAdapter;

/** A MemoryContentStore pre-filled with the production seed docs. */
export async function seededStore(): Promise<MemoryContentStore> {
  const store = new MemoryContentStore('http://localhost:5173/');
  const docs = seedDocs();
  for (const kind of Object.keys(DOC_KEYS) as Array<keyof typeof DOC_KEYS>)
    await store.putJson(DOC_KEYS[kind], docs[kind], { ifNoneMatch: '*' });
  return store;
}

/** Real services (writer, publisher, janitor) over an in-memory store. */
export function testServices(
  store: MemoryContentStore,
  invalidate = async (_paths: string[]) => {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createServices({ config: TEST_CONFIG, auth: fakeAuth, store, invalidate }, queryClient, {
    publishDelayMs: 0,
  });
}
