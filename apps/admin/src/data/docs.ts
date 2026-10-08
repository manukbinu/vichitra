import type { QueryClient } from '@tanstack/react-query';
import { ZodError } from 'zod';
import { DOC_KEYS, parseDoc, type ContentStore, type DocKind, type DocMap } from '@vichitra/shared';

/** A content doc as last read from (or written to) the store, with its ETag. */
export interface DocState<K extends DocKind = DocKind> {
  data: DocMap[K];
  etag: string;
}

export const docQueryKey = (kind: DocKind) => ['doc', kind] as const;

/** The stored JSON failed the strict schema (e.g. hand-edited); shown with its issues. */
export class DocValidationError extends Error {
  readonly issues: Array<{ path: PropertyKey[]; message: string }>;

  constructor(
    readonly kind: DocKind,
    error: ZodError,
  ) {
    super(`${kind}.json: ${formatIssue(error.issues[0])}`);
    this.name = 'DocValidationError';
    this.issues = error.issues.map((i) => ({ path: i.path, message: i.message }));
  }
}

function formatIssue(issue: { path: PropertyKey[]; message: string } | undefined): string {
  if (!issue) return 'invalid content';
  const path = issue.path.filter((p) => typeof p === 'string').join(' › ');
  return path ? `${path}: ${issue.message}` : issue.message;
}

/** Strict parse that converts zod failures into DocValidationError (NewerSchemaError passes through). */
export function parseStrict<K extends DocKind>(kind: K, raw: unknown): DocMap[K] {
  try {
    return parseDoc(kind, raw);
  } catch (e) {
    if (e instanceof ZodError) throw new DocValidationError(kind, e);
    throw e;
  }
}

/** Read + migrate + validate one doc. null = the file does not exist yet. */
export async function loadDoc<K extends DocKind>(
  store: ContentStore,
  kind: K,
): Promise<DocState<K> | null> {
  const hit = await store.getJson(DOC_KEYS[kind]);
  if (!hit) return null;
  return { data: parseStrict(kind, hit.data), etag: hit.etag };
}

/** Cached doc if present, otherwise fetched (and cached). */
export function ensureDoc<K extends DocKind>(
  queryClient: QueryClient,
  store: ContentStore,
  kind: K,
): Promise<DocState<K> | null> {
  return queryClient.ensureQueryData({
    queryKey: docQueryKey(kind),
    queryFn: () => loadDoc(store, kind),
  });
}
