import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, MessageCircle, Save, Trash, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import {
  Design,
  fillTemplate,
  ImageAsset,
  nowIstIso,
  waLink,
  type CategoryId,
  type SettingsDoc,
} from '@vichitra/shared';
import { CategoryChip } from '@/components/brand';
import { SwitchField, TextAreaField, TextField } from '@/components/form/fields';
import { ImageField } from '@/components/form/ImageField';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { useAssetTracker } from '@/components/form/useAssetTracker';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogTitle, SheetContent } from '@/components/ui/dialog';
import { useDocMutation } from '@/data/hooks';
import { useServices } from '@/data/services';
import { siteLink } from '@/lib/site';
import { defaultAlt, parseTags, tagProblem } from './galleryOps';

const DesignForm = z
  .object({
    title: Design.shape.title,
    description: Design.shape.description,
    alt: Design.shape.alt,
    tags: z.string().max(400),
    note: Design.shape.note,
    featured: z.boolean(),
    published: z.boolean(),
    image: ImageAsset,
  })
  .superRefine((v, ctx) => {
    const problem = tagProblem(parseTags(v.tags));
    if (problem) ctx.addIssue({ code: 'custom', path: ['tags'], message: problem });
  });
type DesignFormIn = z.input<typeof DesignForm>;

const toForm = (d: Design): DesignFormIn => ({
  title: d.title,
  description: d.description,
  alt: d.alt,
  tags: d.tags.join(', '),
  note: d.note,
  featured: d.featured,
  published: d.published,
  image: d.image,
});

/** Edit one design: text, flags, replace image, WhatsApp preview, view on site, delete. */
export function DesignEditSheet({
  design,
  settings,
  onClose,
  onDelete,
}: {
  design: Design | null;
  settings: SettingsDoc;
  onClose: () => void;
  onDelete: (design: Design) => void;
}) {
  return (
    <Dialog open={Boolean(design)} onOpenChange={(open) => !open && onClose()}>
      {design ? (
        <EditForm
          key={design.id}
          design={design}
          settings={settings}
          onClose={onClose}
          onDelete={onDelete}
        />
      ) : null}
    </Dialog>
  );
}

function EditForm({
  design,
  settings,
  onClose,
  onDelete,
}: {
  design: Design;
  settings: SettingsDoc;
  onClose: () => void;
  onDelete: (design: Design) => void;
}) {
  const { config } = useServices();
  const { mutate, isSaving } = useDocMutation('gallery');
  const tracker = useAssetTracker();
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = useForm<DesignFormIn, unknown, z.output<typeof DesignForm>>({
    resolver: zodResolver(DesignForm),
    defaultValues: toForm(design),
  });
  const { isDirty } = form.formState;

  // Another device changed this design while the sheet is open and nothing is typed yet → show it.
  useEffect(() => {
    if (!form.formState.isDirty) form.reset(toForm(design));
  }, [design, form]);

  const category = design.category as CategoryId;
  const categoryName = settings.categories.find((c) => c.id === category)?.name ?? category;
  const title = useWatch({ control: form.control, name: 'title' });
  const link = siteLink(config.siteUrl, `/${category}?d=${design.code}`);
  const message = fillTemplate(settings.contact.whatsappTemplates.design, {
    brand: settings.brand.name,
    code: design.code,
    title: title || design.title,
    category: categoryName,
    link,
  });

  const submit = form.handleSubmit(async (values) => {
    const outcome = await mutate(
      (draft) => {
        const d = draft.designs.find((x) => x.id === design.id);
        if (!d) return;
        Object.assign(d, { ...values, tags: parseTags(values.tags), updatedAt: nowIstIso() });
      },
      { section: `designs.${design.id}`, label: `Design ${design.code}` },
    );
    if (outcome.status === 'saved') {
      const saved = outcome.doc.designs.find((d) => d.id === design.id);
      if (saved) form.reset(toForm(saved));
      void tracker.cleanup();
    }
    if (outcome.status === 'discarded') form.reset(toForm(design));
  });

  const requestClose = () => (form.formState.isDirty ? setConfirmClose(true) : onClose());

  return (
    <SheetContent
      onEscapeKeyDown={(e) => {
        if (form.formState.isDirty) {
          e.preventDefault();
          setConfirmClose(true);
        }
      }}
      onInteractOutside={(e) => {
        if (form.formState.isDirty) {
          e.preventDefault();
          setConfirmClose(true);
        }
      }}
    >
      <UnsavedChangesGuard when={isDirty} />
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <DialogTitle className="flex items-center gap-2">
            Edit {design.code} <CategoryChip category={category} label={categoryName} />
          </DialogTitle>
          <DialogDescription className="truncate text-sm">{design.title}</DialogDescription>
        </div>
        <Button size="icon" variant="ghost" aria-label="Close" onClick={requestClose}>
          <X aria-hidden />
        </Button>
      </div>

      <form
        id="design-form"
        onSubmit={(e) => void submit(e)}
        className="flex-1 space-y-5 overflow-y-auto px-4 py-5"
      >
        <Controller
          control={form.control}
          name="image"
          render={({ field }) => (
            <ImageField
              label="Photo"
              value={field.value as ImageAsset}
              onChange={(asset) => asset && field.onChange(asset)}
              preset="design"
              tracker={tracker}
              alt={design.alt}
              allowRemove={false}
            />
          )}
        />
        <TextField control={form.control} name="title" label="Title" maxLength={80} />
        <TextAreaField
          control={form.control}
          name="description"
          label="Description"
          rows={3}
          maxLength={500}
        />
        <div className="space-y-1.5">
          <TextField
            control={form.control}
            name="alt"
            label="Image description for blind visitors (alt text)"
            description="Describe what the design looks like."
            maxLength={160}
          />
          <Button
            size="sm"
            variant="link"
            onClick={() =>
              form.setValue('alt', defaultAlt(categoryName, design.code, title || design.title), {
                shouldDirty: true,
              })
            }
          >
            Use suggested text
          </Button>
        </div>
        <TextField
          control={form.control}
          name="tags"
          label="Tags"
          description="Separate with commas, e.g. flame, bold, fine line. Visitors can filter by these."
          permanence={false}
        />
        <TextField
          control={form.control}
          name="note"
          label="Note"
          description="e.g. Best on forearm · about 10 cm"
          maxLength={120}
        />
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <SwitchField
            control={form.control}
            name="published"
            label="Show on website"
            description="Turn off to hide this design without deleting it."
          />
          <SwitchField
            control={form.control}
            name="featured"
            label="Featured"
            description="Featured designs appear on the home page."
          />
        </div>

        <div className="rounded-lg border bg-muted/50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <MessageCircle className="size-4" aria-hidden /> WhatsApp message customers will send
          </p>
          <p className="mt-2 rounded-md bg-[#DCF8C6] p-3 text-[15px] whitespace-pre-line text-black">
            {message}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="secondary">
              <a
                href={waLink(settings.contact.whatsappNumber, message)}
                target="_blank"
                rel="noreferrer"
              >
                Test on WhatsApp
              </a>
            </Button>
            <Button asChild size="sm" variant="secondary">
              <a href={link} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden /> View on site
              </a>
            </Button>
          </div>
        </div>

        <div className="border-t pt-4">
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash aria-hidden /> Delete this design
          </Button>
        </div>
      </form>

      <div className="pb-safe flex items-center gap-2 border-t bg-card px-4 py-3">
        <p className="flex-1 text-sm font-semibold text-muted-foreground" aria-live="polite">
          {isSaving ? 'Saving…' : isDirty ? 'Unsaved changes' : 'No changes'}
        </p>
        <Button variant="secondary" onClick={requestClose}>
          Close
        </Button>
        <Button
          type="submit"
          form="design-form"
          variant="primary"
          loading={isSaving}
          disabled={!isDirty}
        >
          {isSaving ? null : <Save aria-hidden />} Save
        </Button>
      </div>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes to {design.code} are not saved yet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                form.reset(toForm(design));
                onClose();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {design.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              It disappears from the website straight away. You can undo for a few seconds; after
              that the photo is removed. Its code is never reused.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                form.reset(toForm(design));
                onDelete(design);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SheetContent>
  );
}
