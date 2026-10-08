import { useQueries, useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import {
  ContentStoreError,
  NewerSchemaError,
  type ContentStore,
  type DocKind,
} from '@vichitra/shared';
import { useAppState } from './appState';
import { DocValidationError, docQueryKey, loadDoc, type DocState } from './docs';
import { useServices } from './services';
import type { Recipe, WriteOptions, WriteOutcome } from './writer';

function docQueryOptions<K extends DocKind>(
  store: ContentStore,
  kind: K,
): UseQueryOptions<DocState<K> | null> {
  return {
    queryKey: docQueryKey(kind),
    queryFn: async () => {
      try {
        return await loadDoc(store, kind);
      } catch (e) {
        if (e instanceof NewerSchemaError) useAppState.getState().markSchemaTooNew();
        throw e;
      }
    },
    staleTime: 15_000,
    retry: (count, e) =>
      count < 2 &&
      !(e instanceof NewerSchemaError) &&
      !(e instanceof DocValidationError) &&
      !(e instanceof ContentStoreError && e.code === 'access-denied'),
  };
}

/** One content doc: `data` is { data, etag }, null when the file doesn't exist yet. */
export function useDoc<K extends DocKind>(kind: K) {
  const { store } = useServices();
  return useQuery(docQueryOptions(store, kind));
}

export type DocGateState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown; retry: () => void }
  | { status: 'missing'; kind: DocKind; retry: () => void };

type ReadyDocs<T extends readonly DocKind[]> = { [K in T[number]]: DocState<K> };

/**
 * Several docs at once. Screens render <DocFallback {...state}/> until all are ready:
 *   const docs = useDocs(['settings', 'gallery']); if (!docs.ready) return <DocFallback {...docs.state} />;
 */
export function useDocs<const T extends readonly DocKind[]>(
  kinds: T,
): { ready: true; docs: ReadyDocs<T> } | { ready: false; state: DocGateState } {
  const { store } = useServices();
  const results = useQueries({ queries: kinds.map((kind) => docQueryOptions(store, kind)) });
  const failed = results.find((r) => r.isError);
  if (failed)
    return {
      ready: false,
      state: { status: 'error', error: failed.error, retry: () => void failed.refetch() },
    };
  if (results.some((r) => r.data === undefined))
    return { ready: false, state: { status: 'loading' } };
  const missing = results.findIndex((r) => r.data === null);
  if (missing >= 0)
    return {
      ready: false,
      state: {
        status: 'missing',
        kind: kinds[missing] as DocKind,
        retry: () => void results[missing]?.refetch(),
      },
    };
  const docs = Object.fromEntries(kinds.map((k, i) => [k, results[i]?.data])) as ReadyDocs<T>;
  return { ready: true, docs };
}

/**
 * Save changes to one doc: `await mutate(draft => { draft.contact = values }, { section: 'contact', label: 'Contact' })`.
 * Never throws; failures are shown to the owner and returned as { status: 'failed' }.
 */
export function useDocMutation<K extends DocKind>(kind: K) {
  const { writer } = useServices();
  const [pending, setPending] = useState(0);
  const mutate = useCallback(
    async (recipe: Recipe<K>, options: WriteOptions): Promise<WriteOutcome<K>> => {
      setPending((n) => n + 1);
      try {
        return await writer.save(kind, recipe, options);
      } finally {
        setPending((n) => n - 1);
      }
    },
    [writer, kind],
  );
  return { mutate, isSaving: pending > 0 };
}
