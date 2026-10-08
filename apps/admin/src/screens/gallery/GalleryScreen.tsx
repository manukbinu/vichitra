import { CheckSquare, Eye, EyeOff, ImagePlus, Search, Star, StarOff, Trash, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Navigate, NavLink, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  CATEGORY_IDS,
  CATEGORY_META,
  isCategoryId,
  nowIstIso,
  type CategoryId,
  type Design,
} from '@vichitra/shared';
import { DocFallback } from '@/components/DocFallback';
import { PageHeader } from '@/components/layout/PageHeader';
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
import { Input } from '@/components/ui/input';
import { Card, Notice } from '@/components/ui/misc';
import { useDocMutation, useDocs } from '@/data/hooks';
import { useServices } from '@/data/services';
import { cn, pluralize } from '@/lib/utils';
import { DesignEditSheet } from './DesignEditSheet';
import { DesignGrid } from './DesignGrid';
import {
  categoryDesigns,
  filterDesigns,
  removeDesigns,
  reorderDesigns,
  restoreDesigns,
  updateDesigns,
  type GalleryFilter,
} from './galleryOps';
import { UploadPanel } from './UploadPanel';

const FILTERS: Array<{ id: GalleryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'featured', label: 'Featured' },
];

/** Undo window after deleting designs, before their photos are removed. */
const UNDO_MS = 8000;

export function GalleryScreen() {
  const { category } = useParams();
  if (!isCategoryId(category)) return <Navigate to="/gallery/agni" replace />;
  return <GalleryView key={category} category={category} />;
}

function GalleryView({ category }: { category: CategoryId }) {
  const docs = useDocs(['gallery', 'settings'] as const);
  const { writer, janitor } = useServices();
  const { mutate } = useDocMutation('gallery');
  const [params, setParams] = useSearchParams();
  const [showUpload, setShowUpload] = useState(params.get('upload') === '1');
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [search, setSearch] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(params.get('d'));
  const [pendingOrder, setPendingOrder] = useState<string[] | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const reorderToken = useRef(0);

  if (!docs.ready) return <DocFallback {...docs.state} />;
  const { gallery, settings } = docs.docs;
  const names = Object.fromEntries(settings.data.categories.map((c) => [c.id, c.name])) as Record<
    CategoryId,
    string
  >;
  const categoryName = names[category] ?? CATEGORY_META[category].defaultName;

  let ordered = categoryDesigns(gallery.data.designs, category);
  if (pendingOrder) {
    const pos = new Map(pendingOrder.map((id, i) => [id, i]));
    ordered = [...ordered].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6));
  }
  const visible = filterDesigns(ordered, filter, search);
  const canReorder = filter === 'all' && !search.trim() && ordered.length > 1;
  const editing = editingId ? (gallery.data.designs.find((d) => d.id === editingId) ?? null) : null;
  const selectedIds = [...selected].filter((id) => ordered.some((d) => d.id === id));

  const openEditor = (id: string | null) => {
    setEditingId(id);
    const next = new URLSearchParams(params);
    if (id) next.set('d', id);
    else next.delete('d');
    next.delete('upload');
    setParams(next, { replace: true });
  };

  const reorder = async (ids: string[]) => {
    const token = ++reorderToken.current;
    setPendingOrder(ids);
    await mutate((draft) => reorderDesigns(draft, category, ids), {
      section: 'designs',
      label: 'Design order',
    });
    if (token === reorderToken.current) setPendingOrder(null);
  };

  const bulkUpdate = async (
    patch: Partial<Pick<Design, 'published' | 'featured'>>,
    label: string,
  ) => {
    const ids = selectedIds;
    if (!ids.length) return;
    const outcome = await mutate((draft) => updateDesigns(draft, ids, patch, nowIstIso()), {
      section: ids.map((id) => `designs.${id}`),
      label,
    });
    if (outcome.status === 'saved') setSelected(new Set());
  };

  /** Remove from gallery.json now; delete the photo files only after the Undo window. */
  const deleteDesigns = async (ids: string[]) => {
    const removed = gallery.data.designs.filter((d) => ids.includes(d.id));
    if (!removed.length) return;
    const sections = ids.map((id) => `designs.${id}`);
    const outcome = await mutate((draft) => removeDesigns(draft, ids), {
      section: sections,
      label: 'Delete designs',
      quiet: true,
    });
    if (outcome.status !== 'saved') return;
    setSelected(new Set());
    if (editingId && ids.includes(editingId)) openEditor(null);
    let undone = false;
    const timer = setTimeout(() => {
      if (!undone)
        void janitor.purge(
          removed.map((d) => d.image),
          { invalidate: true },
        );
    }, UNDO_MS + 500);
    const codes = removed.map((d) => d.code);
    toast.success(
      `Deleted ${codes.length > 3 ? pluralize(codes.length, 'design') : codes.join(', ')}`,
      {
        description: 'Removed from the website.',
        duration: UNDO_MS,
        action: {
          label: 'Undo',
          onClick: () => {
            undone = true;
            clearTimeout(timer);
            void writer.save('gallery', (draft) => restoreDesigns(draft, removed), {
              section: sections,
              label: 'Undo delete',
            });
          },
        },
      },
    );
  };

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <PageHeader
        title="Gallery"
        description="Your designs, grouped by category. Drag or use the arrows to change the order on the website."
        actions={
          <Button variant="primary" onClick={() => setShowUpload((v) => !v)}>
            <ImagePlus aria-hidden /> Upload designs
          </Button>
        }
      />

      <nav
        aria-label="Categories"
        className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 sm:inline-grid sm:w-auto"
      >
        {CATEGORY_IDS.map((id) => {
          const count = gallery.data.designs.filter((d) => d.category === id).length;
          return (
            <NavLink
              key={id}
              to={`/gallery/${id}`}
              className={({ isActive }) =>
                cn(
                  'flex h-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-bold text-muted-foreground transition-colors',
                  isActive && 'shadow-sm',
                )
              }
              style={({ isActive }) =>
                isActive
                  ? {
                      backgroundColor: CATEGORY_META[id].themeColor,
                      color: CATEGORY_META[id].accent,
                    }
                  : undefined
              }
            >
              {names[id] ?? CATEGORY_META[id].defaultName}
              <span className="text-xs opacity-80">{count}</span>
            </NavLink>
          );
        })}
      </nav>

      {showUpload ? (
        <div className="mb-5">
          <UploadPanel
            category={category}
            categoryName={categoryName}
            designCount={gallery.data.designs.length}
            onClose={() => setShowUpload(false)}
          />
        </div>
      ) : null}

      <Card className="mb-4 p-3 sm:p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              placeholder="Search by code, title or tag"
              aria-label="Search designs"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-1 overflow-x-auto" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? 'primary' : 'ghost'}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant={selecting ? 'secondary' : 'ghost'}
            onClick={() => {
              setSelecting((v) => !v);
              setSelected(new Set());
            }}
          >
            {selecting ? <X aria-hidden /> : <CheckSquare aria-hidden />}
            {selecting ? 'Done' : 'Select'}
          </Button>
        </div>
        {!canReorder && ordered.length > 1 && !selecting ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Clear the search and choose “All” to change the order.
          </p>
        ) : null}
      </Card>

      {ordered.length === 0 ? (
        <Card className="py-10 text-center">
          <ImagePlus className="mx-auto mb-2 size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-bold">No {categoryName} designs yet</p>
          <p className="text-[15px] text-muted-foreground">
            Upload photos and they’ll get codes like {CATEGORY_META[category].codePrefix}-001.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => setShowUpload(true)}>
            <ImagePlus aria-hidden /> Upload designs
          </Button>
        </Card>
      ) : visible.length === 0 ? (
        <Notice tone="info">No designs match this filter.</Notice>
      ) : (
        <DesignGrid
          designs={visible}
          canReorder={canReorder}
          selecting={selecting}
          selected={selected}
          onToggleSelect={toggleSelect}
          onOpen={(id) => openEditor(id)}
          onReorder={(ids) => void reorder(ids)}
        />
      )}

      {selecting ? (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-4 rounded-lg border bg-card/95 p-2 shadow-lg backdrop-blur md:bottom-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="mr-auto px-2 text-sm font-bold" aria-live="polite">
              {selectedIds.length ? `${selectedIds.length} selected` : 'Tap designs to select'}
            </p>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set(visible.map((d) => d.id)))}
            >
              Select all
            </Button>
            <Button
              size="sm"
              disabled={!selectedIds.length}
              onClick={() => void bulkUpdate({ published: true }, 'Publish designs')}
            >
              <Eye aria-hidden /> Publish
            </Button>
            <Button
              size="sm"
              disabled={!selectedIds.length}
              onClick={() => void bulkUpdate({ published: false }, 'Hide designs')}
            >
              <EyeOff aria-hidden /> Hide
            </Button>
            <Button
              size="sm"
              disabled={!selectedIds.length}
              onClick={() => void bulkUpdate({ featured: true }, 'Feature designs')}
            >
              <Star aria-hidden /> Feature
            </Button>
            <Button
              size="sm"
              disabled={!selectedIds.length}
              onClick={() => void bulkUpdate({ featured: false }, 'Unfeature designs')}
            >
              <StarOff aria-hidden /> Unfeature
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={!selectedIds.length}
              onClick={() => setConfirmBulkDelete(true)}
            >
              <Trash aria-hidden /> Delete
            </Button>
          </div>
        </div>
      ) : null}

      <AlertDialog open={confirmBulkDelete} onOpenChange={setConfirmBulkDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pluralize(selectedIds.length, 'design')}?</AlertDialogTitle>
            <AlertDialogDescription>
              They disappear from the website straight away. You can undo for a few seconds; after
              that the photos are removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void deleteDesigns(selectedIds)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DesignEditSheet
        design={editing}
        settings={settings.data}
        onClose={() => openEditor(null)}
        onDelete={(d) => void deleteDesigns([d.id])}
      />
    </>
  );
}
