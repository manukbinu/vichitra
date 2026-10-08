import { RefreshCw, TriangleAlert } from 'lucide-react';
import { useAppState } from '@/data/appState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';
import { Button } from './ui/button';

/** "Changed on another device: Keep mine / Load theirs" (asked by the doc writer). */
export function ConflictDialog() {
  const prompt = useAppState((s) => s.conflicts[0]);
  const resolve = useAppState((s) => s.resolveConflict);
  return (
    <AlertDialog
      open={Boolean(prompt)}
      onOpenChange={(open) => {
        // Escape = the safe choice: don't overwrite the other device's change.
        if (!open && prompt) resolve(prompt.id, 'theirs');
      }}
    >
      {prompt ? (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Changed on another device</AlertDialogTitle>
            <AlertDialogDescription>
              “{prompt.label}” was changed on another phone, computer or browser tab while you were
              editing. Which version should the website use?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              <strong className="text-foreground">Keep mine</strong> saves your change on top of
              theirs.
            </li>
            <li>
              <strong className="text-foreground">Load theirs</strong> drops your change and shows
              their version.
            </li>
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => resolve(prompt.id, 'theirs')}>
              Load theirs
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => resolve(prompt.id, 'mine')}>
              Keep mine
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      ) : null}
    </AlertDialog>
  );
}

/** Blocking "reload the page" prompt (e.g. content deleted elsewhere). */
export function FatalDialog() {
  const fatal = useAppState((s) => s.fatal);
  return (
    <AlertDialog open={Boolean(fatal)}>
      {fatal ? (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{fatal.title}</AlertDialogTitle>
            <AlertDialogDescription>{fatal.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => window.location.reload()}>
              Reload page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      ) : null}
    </AlertDialog>
  );
}

/** Shown when content was saved by a newer admin build: saving now could lose data. */
export function SchemaBanner() {
  const tooNew = useAppState((s) => s.schemaTooNew);
  if (!tooNew) return null;
  return (
    <div
      role="alert"
      className="flex items-center gap-3 bg-destructive px-4 py-3 text-sm font-semibold text-white"
    >
      <TriangleAlert className="size-5 shrink-0" aria-hidden />
      <p className="flex-1">
        The admin was updated — refresh this page. Saving is paused until you do.
      </p>
      <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
        <RefreshCw aria-hidden /> Refresh
      </Button>
    </div>
  );
}
