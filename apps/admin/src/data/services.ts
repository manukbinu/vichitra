import type { QueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import type { Adapters } from '@/adapters/types';
import { useAppState } from './appState';
import { MediaJanitor } from './janitor';
import { Publisher } from './publisher';
import { DocWriter } from './writer';

/** Adapters + the app's long-lived helpers, created once at boot. */
export interface Services extends Adapters {
  queryClient: QueryClient;
  writer: DocWriter;
  publisher: Publisher;
  janitor: MediaJanitor;
}

export function createServices(
  adapters: Adapters,
  queryClient: QueryClient,
  options: { publishDelayMs?: number } = {},
): Services {
  const publisher = new Publisher(adapters.invalidate, options.publishDelayMs ?? 1000);
  const writer = new DocWriter({
    store: adapters.store,
    queryClient,
    getUserEmail: async () => (await adapters.auth.getCurrentUser())?.email ?? 'admin',
    askConflict: (label) => useAppState.getState().askConflict(label),
    onSaved: ({ announce }) => publisher.contentSaved({ announce }),
    isBlocked: () => useAppState.getState().schemaTooNew,
    onNewerSchema: () => useAppState.getState().markSchemaTooNew(),
  });
  const janitor = new MediaJanitor({ store: adapters.store, queryClient, writer, publisher });
  return { ...adapters, queryClient, writer, publisher, janitor };
}

export const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices() outside <ServicesContext>');
  return services;
}
