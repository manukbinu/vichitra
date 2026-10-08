import { useQueryClient } from '@tanstack/react-query';
import { CloudOff, DatabaseZap, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ContentStoreError, DOC_KEYS, NewerSchemaError, type DocKind } from '@vichitra/shared';
import { DocValidationError, docQueryKey } from '@/data/docs';
import type { DocGateState } from '@/data/hooks';
import { useServices } from '@/data/services';
import { errorMessage } from '@/lib/utils';
import { Button } from './ui/button';
import { Card, Skeleton } from './ui/misc';

const DOC_NAMES: Record<DocKind, string> = {
  settings: 'Website settings',
  gallery: 'Gallery',
  posts: 'Events & offers',
};

/** Loading / error / "content not initialised" states shared by every screen. */
export function DocFallback(state: DocGateState) {
  if (state.status === 'loading') return <LoadingState />;
  if (state.status === 'missing') return <NotInitialised kind={state.kind} />;
  return <LoadError error={state.error} retry={state.retry} />;
}

export function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  let title = 'Could not load your content';
  let body = errorMessage(error);
  if (error instanceof NewerSchemaError) {
    title = 'The admin was updated';
    body = 'Your content was saved by a newer version of the admin. Refresh this page to update.';
  } else if (error instanceof DocValidationError) {
    title = 'A content file has a problem';
    body = `${error.message}. Ask your developer to check it (npm run validate:content).`;
  } else if (error instanceof ContentStoreError && error.code === 'access-denied') {
    title = 'No permission';
    body =
      'This account is not allowed to edit the website. Sign out and sign in with the admin account.';
  } else if (error instanceof ContentStoreError && error.code === 'network') {
    title = 'No connection';
    body = 'Check your internet connection and try again.';
  }
  return (
    <Card className="mx-auto max-w-lg text-center">
      <CloudOff className="mx-auto mb-3 size-10 text-muted-foreground" aria-hidden />
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-1 text-[15px] text-muted-foreground">{body}</p>
      <div className="mt-4 flex justify-center gap-2">
        <Button onClick={retry}>
          <RefreshCw aria-hidden /> Try again
        </Button>
        {error instanceof NewerSchemaError ? (
          <Button variant="primary" onClick={() => window.location.reload()}>
            Refresh page
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

/** The content file doesn't exist yet. Local mode can write the production seed. */
function NotInitialised({ kind }: { kind: DocKind }) {
  const { config, store } = useServices();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const createFromSeed = async () => {
    setBusy(true);
    try {
      const { seedDocs } = await import('@vichitra/shared/seed');
      await store.putJson(DOC_KEYS[kind], seedDocs()[kind], { ifNoneMatch: '*' });
      await queryClient.invalidateQueries({ queryKey: docQueryKey(kind) });
      toast.success(`${DOC_NAMES[kind]} created from the starter content.`);
    } catch (e) {
      if (e instanceof ContentStoreError && e.code === 'already-exists') {
        await queryClient.invalidateQueries({ queryKey: docQueryKey(kind) });
      } else {
        toast.error(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mx-auto max-w-lg text-center">
      <DatabaseZap className="mx-auto mb-3 size-10 text-muted-foreground" aria-hidden />
      <h2 className="text-lg font-bold">Content not initialised</h2>
      <p className="mt-1 text-[15px] text-muted-foreground">
        “{DOC_NAMES[kind]}” ({DOC_KEYS[kind]}) has not been created yet.
      </p>
      {config.mode === 'local' ? (
        <Button
          variant="primary"
          className="mt-4"
          loading={busy}
          onClick={() => void createFromSeed()}
        >
          Create it from the starter content
        </Button>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Ask your developer to run{' '}
          <code className="rounded bg-muted px-1">npm run deploy:seed</code>.
        </p>
      )}
    </Card>
  );
}
