import { Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Sticky save bar. On phones it floats above the bottom tab bar; it is always visible
 * so the owner never has to hunt for "Save" at the bottom of a long form.
 */
export function SaveBar({
  dirty,
  saving,
  onDiscard,
  saveLabel = 'Save changes',
  form,
}: {
  dirty: boolean;
  saving: boolean;
  onDiscard?: () => void;
  saveLabel?: string;
  /** id of the <form> the Save button submits. */
  form?: string;
}) {
  return (
    <div
      className={cn(
        'sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-6 flex items-center gap-2 rounded-lg border bg-card/95 p-2 pl-4 shadow-lg backdrop-blur md:bottom-4',
        dirty ? 'border-brand-to/50' : '',
      )}
    >
      <p className="flex-1 text-sm font-semibold text-muted-foreground" aria-live="polite">
        {saving ? 'Saving…' : dirty ? 'You have unsaved changes' : 'All changes saved'}
      </p>
      {dirty && onDiscard ? (
        <Button variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>
          <Undo2 aria-hidden /> Undo
        </Button>
      ) : null}
      <Button type="submit" form={form} variant="primary" loading={saving} disabled={!dirty}>
        {saving ? null : <Save aria-hidden />}
        {saveLabel}
      </Button>
    </div>
  );
}
