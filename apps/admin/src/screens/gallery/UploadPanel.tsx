import { CircleCheck, CloudUpload, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { nanoid } from 'nanoid';
import { useRef, useState, type DragEvent } from 'react';
import { toast } from 'sonner';
import {
  IMAGE_LIMITS,
  MAX_DESIGNS,
  nowIstIso,
  type CategoryId,
  type ImageAsset,
} from '@vichitra/shared';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, Progress } from '@/components/ui/misc';
import { Switch } from '@/components/ui/switch';
import { useServices } from '@/data/services';
import { ImageError, titleFromFileName } from '@/image/math';
import { prepareAndUpload, type UploadStage } from '@/image/pipeline';
import { newDesignId } from '@/lib/ids';
import { cn, errorMessage, pluralize } from '@/lib/utils';
import { addDesigns, type NewDesignInput } from './galleryOps';

type ItemStatus = 'waiting' | UploadStage | 'saving' | 'done' | 'error';

interface QueueItem {
  key: string;
  file: File;
  status: ItemStatus;
  progress: number;
  message?: string;
  warnings: string[];
  asset?: ImageAsset;
  designId?: string;
}

const STATUS_TEXT: Record<ItemStatus, string> = {
  waiting: 'Waiting…',
  checking: 'Checking…',
  processing: 'Resizing…',
  uploading: 'Uploading…',
  saving: 'Adding to gallery…',
  done: 'Added',
  error: 'Failed',
};

/**
 * Pick or drop up to 20 photos. Each is resized in the browser and uploaded (4 files at a
 * time); then the whole batch is added to gallery.json in ONE save, with codes taken from
 * the category counter (AG-001, AG-002 …).
 */
export function UploadPanel({
  category,
  categoryName,
  designCount,
  onClose,
}: {
  category: CategoryId;
  categoryName: string;
  designCount: number;
  onClose?: () => void;
}) {
  const { store, writer, janitor } = useServices();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [publish, setPublish] = useState(true);
  const [dragging, setDragging] = useState(false);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const patch = (key: string, change: Partial<QueueItem>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...change } : it)));

  const runBatch = async (batch: QueueItem[], published: boolean) => {
    const ready: Array<NewDesignInput & { key: string }> = [];
    for (const item of batch) {
      try {
        const { asset, warnings } = await prepareAndUpload(
          store,
          item.file,
          'design',
          (stage, fraction) => patch(item.key, { status: stage, progress: fraction }),
        );
        const designId = newDesignId();
        patch(item.key, { status: 'saving', progress: 1, asset, warnings, designId });
        ready.push({
          key: item.key,
          id: designId,
          asset,
          title: titleFromFileName(item.file.name),
        });
      } catch (e) {
        patch(item.key, {
          status: 'error',
          message: e instanceof ImageError ? e.message : `Upload failed: ${errorMessage(e)}`,
        });
      }
    }
    if (!ready.length) return;
    const outcome = await writer.save(
      'gallery',
      (draft) => addDesigns(draft, category, categoryName, ready, { published, now: nowIstIso() }),
      { section: ready.map((r) => `designs.${r.id}`), label: `${categoryName} uploads` },
    );
    if (outcome.status === 'saved') {
      for (const r of ready) {
        const code = outcome.doc.designs.find((d) => d.id === r.id)?.code;
        patch(r.key, { status: 'done', message: code ? `Added as ${code}` : 'Added' });
      }
    } else {
      // Not in the gallery → remove the uploaded files again.
      void janitor.purge(
        ready.map((r) => r.asset),
        { invalidate: false },
      );
      for (const r of ready)
        patch(r.key, {
          status: 'error',
          message: 'Could not add to the gallery. Please try again.',
        });
    }
  };

  const addFiles = (list: FileList | File[] | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const busy = items.filter((i) => !['done', 'error'].includes(i.status)).length;
    const room = Math.max(0, IMAGE_LIMITS.maxFilesPerBatch - busy);
    if (files.length > room)
      toast.warning(
        `Up to ${IMAGE_LIMITS.maxFilesPerBatch} photos at a time — added the first ${room}.`,
      );
    if (designCount + busy + Math.min(room, files.length) > MAX_DESIGNS) {
      toast.error(`The gallery is full (${MAX_DESIGNS} designs). Delete old designs first.`);
      return;
    }
    const batch: QueueItem[] = files.slice(0, room).map((file) => ({
      key: nanoid(8),
      file,
      status: 'waiting',
      progress: 0,
      warnings: [],
    }));
    if (!batch.length) return;
    setItems((prev) => [...prev, ...batch]);
    const published = publish;
    chain.current = chain.current.then(() => runBatch(batch, published));
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const active = items.filter((i) => !['done', 'error'].includes(i.status)).length;
  const finished = items.length - active;

  return (
    <Card aria-labelledby="upload-title" className="border-brand-to/40">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 id="upload-title" className="text-[17px] font-bold">
            Upload {categoryName} designs
          </h2>
          <p className="text-sm text-muted-foreground">
            Photos are resized on your phone first, so uploads are quick.
          </p>
        </div>
        {onClose ? (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Close upload panel"
            onClick={onClose}
            disabled={active > 0}
          >
            <X aria-hidden />
          </Button>
        ) : null}
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input/70 bg-muted/40 px-4 py-8 text-center transition-colors hover:bg-muted',
          dragging && 'border-brand-from bg-accent',
        )}
      >
        <CloudUpload className="size-9 text-brand-from" aria-hidden />
        <span className="text-base font-bold">Tap to choose photos</span>
        <span className="text-sm text-muted-foreground">
          or drag them here · JPEG, PNG or WebP · up to 20 at once
        </span>
        <input
          type="file"
          multiple
          accept={IMAGE_LIMITS.acceptedTypes.join(',')}
          className="sr-only"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </label>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-md bg-muted/50 px-3 py-2">
        <Label htmlFor="publish-now" className="flex-1">
          Publish immediately
          <span className="block text-sm font-normal text-muted-foreground">
            {publish
              ? 'New designs appear on the website right away.'
              : 'New designs stay hidden until you publish them.'}
          </span>
        </Label>
        <Switch id="publish-now" checked={publish} onCheckedChange={setPublish} />
      </div>

      {items.length ? (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold" aria-live="polite">
              {active
                ? `${pluralize(active, 'photo')} in progress`
                : `${pluralize(finished, 'photo')} finished`}
            </p>
            {finished ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setItems((prev) => prev.filter((i) => !['done', 'error'].includes(i.status)))
                }
              >
                Clear finished
              </Button>
            ) : null}
          </div>
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.key} className="rounded-md border p-2.5">
                <div className="flex items-center gap-2">
                  {item.status === 'done' ? (
                    <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
                  ) : item.status === 'error' ? (
                    <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
                  ) : (
                    <LoaderCircle
                      className="size-5 shrink-0 animate-spin text-muted-foreground"
                      aria-hidden
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {item.file.name}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 text-xs font-semibold',
                      item.status === 'error' ? 'text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    {item.status === 'done' && item.message
                      ? item.message
                      : STATUS_TEXT[item.status]}
                  </span>
                </div>
                {!['done', 'error', 'waiting'].includes(item.status) ? (
                  <Progress
                    className="mt-2"
                    value={item.progress * 100}
                    label={`Progress for ${item.file.name}`}
                  />
                ) : null}
                {item.status === 'error' && item.message ? (
                  <p className="mt-1.5 text-sm text-destructive">{item.message}</p>
                ) : null}
                {item.warnings.map((w) => (
                  <p key={w} className="mt-1.5 text-sm text-warning">
                    {w}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
