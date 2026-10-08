import { zodResolver } from '@hookform/resolvers/zod';
import type { Draft } from 'immer';
import { useEffect, useId, type ReactNode } from 'react';
import {
  useForm,
  useWatch,
  type DefaultValues,
  type FieldValues,
  type UseFormReturn,
} from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import type { SettingsDoc } from '@vichitra/shared';
import { applyDocIssues } from '@/components/form/issues';
import { SaveBar } from '@/components/form/SaveBar';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { useAssetTracker, type AssetTracker } from '@/components/form/useAssetTracker';
import { docQueryKey, type DocState } from '@/data/docs';
import { useDocMutation } from '@/data/hooks';
import { useServices } from '@/data/services';

export interface SectionFormContext<TIn extends FieldValues, TOut> {
  form: UseFormReturn<TIn, unknown, TOut>;
  /** Live form values (for previews). */
  values: TIn;
  tracker: AssetTracker;
}

/**
 * One settings form = one section of settings.json with its own Save. Validates with the
 * shared zod schema for that section, saves through the doc writer (conflict-safe), and
 * guards unsaved changes. When nothing is typed, edits from another device flow in.
 */
export function SectionForm<TIn extends FieldValues, TOut>({
  settings,
  schema,
  pick,
  apply,
  sections,
  label,
  issuePrefix,
  children,
}: {
  settings: SettingsDoc;
  schema: z.ZodType<TOut, TIn>;
  /** The form's values in a settings doc. */
  pick: (doc: SettingsDoc) => TIn;
  /** Write validated values into the doc draft. */
  apply: (draft: Draft<SettingsDoc>, values: TOut) => void;
  /** Doc paths this form edits (conflict detection + needsReview confirmation). */
  sections: readonly string[];
  label: string;
  /** Doc path of the form root, for placing save-time validation errors on fields. */
  issuePrefix: readonly PropertyKey[];
  children: (ctx: SectionFormContext<TIn, TOut>) => ReactNode;
}) {
  const id = useId();
  const { queryClient } = useServices();
  const { mutate, isSaving } = useDocMutation('settings');
  const tracker = useAssetTracker();
  const form = useForm<TIn, unknown, TOut>({
    resolver: zodResolver(schema),
    defaultValues: pick(settings) as DefaultValues<TIn>,
  });
  const values = useWatch({ control: form.control }) as TIn;
  const { isDirty } = form.formState;

  // Saved on another device while nothing is typed here → show the latest version.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(pick(settings));
    // `pick` is an inline arrow (new every render); only a new settings doc matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, form]);

  const save = form.handleSubmit(
    async (v) => {
      const outcome = await mutate((draft) => apply(draft, v), { section: sections, label });
      if (outcome.status === 'saved') {
        form.reset(pick(outcome.doc));
        void tracker.cleanup();
      } else if (outcome.status === 'discarded') {
        const latest = queryClient.getQueryData<DocState<'settings'>>(docQueryKey('settings'));
        if (latest) form.reset(pick(latest.data));
        toast.info('Loaded the version saved on the other device.');
      } else {
        applyDocIssues(outcome.error, issuePrefix, form.setError);
      }
    },
    () => toast.error('Please fix the fields marked in red, then save again.'),
  );

  return (
    <form id={id} onSubmit={(e) => void save(e)} noValidate className="space-y-4">
      <UnsavedChangesGuard when={isDirty} />
      {children({ form, values, tracker })}
      <SaveBar dirty={isDirty} saving={isSaving} form={id} onDiscard={() => form.reset()} />
    </form>
  );
}
