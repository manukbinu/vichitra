import type { z } from 'zod';
import type { DocKind } from '../paths.ts';
import { GalleryDoc } from './gallery.ts';
import { PostsDoc } from './posts.ts';
import { SettingsDoc } from './settings.ts';

export * from './primitives.ts';
export * from './image.ts';
export * from './settings.ts';
export * from './gallery.ts';
export * from './posts.ts';
export * from './admin-config.ts';

export const DOC_SCHEMAS = {
  settings: SettingsDoc,
  gallery: GalleryDoc,
  posts: PostsDoc,
} as const;

export interface DocMap {
  settings: SettingsDoc;
  gallery: GalleryDoc;
  posts: PostsDoc;
}

/**
 * Schema version this build understands. Bump when a doc's shape changes and add a
 * migration in migrate(). Breaking changes: deploy the public site before the admin.
 */
export const CURRENT_SCHEMA_VERSION: Record<DocKind, number> = {
  settings: 1,
  gallery: 1,
  posts: 1,
};

export class NewerSchemaError extends Error {
  readonly kind: DocKind;
  readonly found: number;
  constructor(kind: DocKind, found: number) {
    super(`${kind}.json was saved by a newer admin (v${found}). Refresh the page to update.`);
    this.name = 'NewerSchemaError';
    this.kind = kind;
    this.found = found;
  }
}

function versionOf(raw: unknown): number {
  if (raw && typeof raw === 'object' && 'schemaVersion' in raw) {
    const v = (raw as { schemaVersion: unknown }).schemaVersion;
    if (typeof v === 'number') return v;
  }
  return 0;
}

/** Upgrade an older document to the current version. No migrations exist yet (v1). */
export function migrate(kind: DocKind, raw: unknown): unknown {
  const v = versionOf(raw);
  if (v > CURRENT_SCHEMA_VERSION[kind]) throw new NewerSchemaError(kind, v);
  return raw;
}

/** Strict parse (admin before every save, scripts). Throws ZodError / NewerSchemaError. */
export function parseDoc<K extends DocKind>(kind: K, raw: unknown): DocMap[K] {
  return DOC_SCHEMAS[kind].parse(migrate(kind, raw)) as DocMap[K];
}

/** Non-throwing parse (public site). */
export function safeParseDoc<K extends DocKind>(
  kind: K,
  raw: unknown,
): { success: true; data: DocMap[K] } | { success: false; error: Error } {
  try {
    const result = (DOC_SCHEMAS[kind] as z.ZodType).safeParse(migrate(kind, raw));
    return result.success
      ? { success: true, data: result.data as DocMap[K] }
      : { success: false, error: result.error };
  } catch (e) {
    return { success: false, error: e as Error };
  }
}
