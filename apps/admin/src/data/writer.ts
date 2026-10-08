import type { QueryClient } from '@tanstack/react-query';
import { produce, type Draft } from 'immer';
import { toast } from 'sonner';
import {
  ContentStoreError,
  DOC_KEYS,
  NewerSchemaError,
  nowIstIso,
  type ContentStore,
  type DocKind,
  type DocMap,
} from '@vichitra/shared';
import { sectionsEqual } from '@/lib/objects';
import { errorMessage } from '@/lib/utils';
import { useAppState, type ConflictChoice } from './appState';
import {
  DocValidationError,
  docQueryKey,
  ensureDoc,
  loadDoc,
  parseStrict,
  type DocState,
} from './docs';
import { removeReviewed } from './needsReview';

export type Recipe<K extends DocKind> = (draft: Draft<DocMap[K]>) => void;

export interface WriteOptions {
  /**
   * Doc path(s) this change touches, e.g. 'contact', 'designs.d_abc', 'posts.p_xyz'
   * (array items are addressed by id). On a 412 the change is re-applied silently when
   * these sections are unchanged on the server; otherwise the owner is asked.
   * An empty list means the change is always safe to re-apply.
   */
  section: string | readonly string[];
  /** Human name of what is being saved, used in messages ("Contact details"). */
  label: string;
  /** Extra settings `meta.needsReview` keys this save confirms. */
  confirmsReview?: readonly string[];
  /** Don't show the "Saved — live on the website" toast (the caller shows its own). */
  quiet?: boolean;
}

export type WriteOutcome<K extends DocKind> =
  | { status: 'saved'; doc: DocMap[K] }
  | { status: 'discarded' }
  | { status: 'failed'; error: unknown };

export class SavesBlockedError extends Error {
  constructor() {
    super('The admin was updated — refresh this page before saving.');
    this.name = 'SavesBlockedError';
  }
}

export interface DocWriterDeps {
  store: ContentStore;
  queryClient: QueryClient;
  getUserEmail: () => Promise<string>;
  askConflict: (label: string) => Promise<ConflictChoice>;
  onSaved: (options: { announce: boolean }) => void;
  /** True once a newer schema was seen: saving would drop fields this build doesn't know. */
  isBlocked: () => boolean;
  onNewerSchema: () => void;
}

/** Silent re-applies before the owner is asked (protects against a save loop). */
const MAX_SILENT_RETRIES = 3;

/**
 * Read → change → conditional write, one doc at a time.
 *  1. next = immer(base, recipe), stamped with updatedAt (IST) / updatedBy
 *  2. strict zod parse BEFORE writing (a bad doc never reaches the site)
 *  3. PUT with If-Match: base ETag
 *  4. on 412/409: refetch; if the targeted sections are untouched remotely, re-apply the
 *     recipe on the fresh doc silently; otherwise ask "Keep mine / Load theirs".
 * Writes to the same doc are serialised so each one starts from the previous result.
 */
export class DocWriter {
  private readonly queues = new Map<DocKind, Promise<unknown>>();

  constructor(private readonly deps: DocWriterDeps) {}

  /** Resolves once every queued write has finished. */
  async idle(): Promise<void> {
    for (;;) {
      const pending = [...this.queues.values()];
      await Promise.allSettled(pending);
      const now = [...this.queues.values()];
      if (now.length === pending.length && now.every((p, i) => p === pending[i])) return;
    }
  }

  /** Throwing core (used by tests and by save()). */
  write<K extends DocKind>(
    kind: K,
    recipe: Recipe<K>,
    options: WriteOptions,
  ): Promise<WriteOutcome<K>> {
    const previous = this.queues.get(kind) ?? Promise.resolve();
    const run = previous.then(
      () => this.run(kind, recipe, options),
      () => this.run(kind, recipe, options),
    );
    this.queues.set(
      kind,
      run.catch(() => undefined),
    );
    return run;
  }

  /** Never throws: failures are reported to the owner and returned as { status: 'failed' }. */
  async save<K extends DocKind>(
    kind: K,
    recipe: Recipe<K>,
    options: WriteOptions,
  ): Promise<WriteOutcome<K>> {
    try {
      return await this.write(kind, recipe, options);
    } catch (error) {
      reportSaveError(error, options.label);
      return { status: 'failed', error };
    }
  }

  private async run<K extends DocKind>(
    kind: K,
    recipe: Recipe<K>,
    options: WriteOptions,
  ): Promise<WriteOutcome<K>> {
    const { store, queryClient } = this.deps;
    if (this.deps.isBlocked()) throw new SavesBlockedError();
    const sections = typeof options.section === 'string' ? [options.section] : [...options.section];
    const email = await this.deps.getUserEmail();

    let base = await this.guard(() => ensureDoc(queryClient, store, kind));
    if (!base) throw new ContentStoreError('deleted-elsewhere', `${kind}.json does not exist`, 404);

    for (let attempt = 0; ; attempt++) {
      const next = buildNext(kind, base.data, recipe, {
        email,
        sections,
        confirmsReview: options.confirmsReview ?? [],
      });
      try {
        const { etag } = await store.putJson(DOC_KEYS[kind], next, { ifMatch: base.etag });
        queryClient.setQueryData<DocState<K>>(docQueryKey(kind), { data: next, etag });
        this.deps.onSaved({ announce: !options.quiet });
        return { status: 'saved', doc: next };
      } catch (e) {
        if (!(e instanceof ContentStoreError) || e.code !== 'precondition-failed') throw e;
        const fresh = await this.guard(() => loadDoc(store, kind));
        if (!fresh)
          throw new ContentStoreError(
            'deleted-elsewhere',
            `${kind}.json was deleted elsewhere`,
            404,
          );
        queryClient.setQueryData<DocState<K>>(docQueryKey(kind), fresh);
        if (attempt < MAX_SILENT_RETRIES && sectionsEqual(base.data, fresh.data, sections)) {
          base = fresh;
          continue;
        }
        const choice = await this.deps.askConflict(options.label);
        if (choice === 'theirs') return { status: 'discarded' };
        base = fresh;
      }
    }
  }

  private async guard<T>(load: () => Promise<T>): Promise<T> {
    try {
      return await load();
    } catch (e) {
      if (e instanceof NewerSchemaError) this.deps.onNewerSchema();
      throw e;
    }
  }
}

/** Apply a recipe and stamp the doc; throws DocValidationError when the result is invalid. */
export function buildNext<K extends DocKind>(
  kind: K,
  base: DocMap[K],
  recipe: Recipe<K>,
  ctx: {
    email: string;
    sections: readonly string[];
    confirmsReview: readonly string[];
    now?: Date;
  },
): DocMap[K] {
  const next = produce(base, (draft) => {
    recipe(draft);
    const stamped = draft as Draft<{ updatedAt: string; updatedBy: string }>;
    stamped.updatedAt = nowIstIso(ctx.now);
    stamped.updatedBy = ctx.email.slice(0, 120);
    if (kind === 'settings') {
      const settings = draft as Draft<DocMap['settings']>;
      settings.meta.needsReview = removeReviewed(settings.meta.needsReview, [
        ...ctx.sections,
        ...ctx.confirmsReview,
      ]);
    }
  });
  return parseStrict(kind, next);
}

/** Owner-facing message for a failed save. */
export function reportSaveError(error: unknown, label: string): void {
  const state = useAppState.getState();
  if (error instanceof NewerSchemaError || error instanceof SavesBlockedError)
    state.markSchemaTooNew();
  if (error instanceof ContentStoreError && error.code === 'deleted-elsewhere')
    state.showFatal({
      title: 'This content was removed elsewhere',
      body: 'The file was deleted or restored from a backup on another device. Reload the page to continue.',
    });
  toast.error(saveErrorMessage(error, label));
}

export function saveErrorMessage(error: unknown, label: string): string {
  if (error instanceof NewerSchemaError || error instanceof SavesBlockedError)
    return 'Not saved: the admin was updated — refresh this page and try again.';
  if (error instanceof DocValidationError)
    return `Not saved — please check ${error.message.replace(/^\w+\.json: /, '')}`;
  if (error instanceof ContentStoreError) {
    switch (error.code) {
      case 'network':
        return `"${label}" was not saved: no internet connection. Check your connection and try again.`;
      case 'access-denied':
        return `"${label}" was not saved: permission denied. Please sign out and sign in again.`;
      case 'deleted-elsewhere':
        return `"${label}" was not saved: the content file was removed elsewhere. Reload the page.`;
      default:
        return `"${label}" was not saved: ${error.message}`;
    }
  }
  return `"${label}" was not saved: ${errorMessage(error)}`;
}
