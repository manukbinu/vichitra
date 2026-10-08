import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Pencil, Star } from 'lucide-react';
import type { PointerEvent } from 'react';
import type { Design } from '@vichitra/shared';
import { AssetImage } from '@/components/AssetImage';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

/**
 * Mouse/pen drags start after a small movement. Touch is left to TouchSensor (long-press
 * 250 ms), so a finger can still scroll the page through the grid.
 */
class MousePointerSensor extends PointerSensor {
  static override activators = [
    {
      eventName: 'onPointerDown' as const,
      handler: ({ nativeEvent }: PointerEvent) =>
        nativeEvent.pointerType !== 'touch' && nativeEvent.isPrimary && nativeEvent.button === 0,
    },
  ];
}

interface GridProps {
  designs: Design[];
  canReorder: boolean;
  selecting: boolean;
  selected: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  onOpen: (id: string) => void;
  onReorder: (orderedIds: string[]) => void;
}

export function DesignGrid({
  designs,
  canReorder,
  selecting,
  selected,
  onToggleSelect,
  onOpen,
  onReorder,
}: GridProps) {
  const sensors = useSensors(
    useSensor(MousePointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = designs.map((d) => d.id);
  const codeOf = (id: unknown) => designs.find((d) => d.id === id)?.code ?? 'design';
  const positionOf = (id: unknown) => ids.indexOf(String(id)) + 1;

  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${codeOf(active.id)}, position ${positionOf(active.id)} of ${ids.length}.`,
    onDragOver: ({ active, over }) =>
      over ? `${codeOf(active.id)} moved to position ${positionOf(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${codeOf(active.id)} dropped at position ${positionOf(over.id)}.`
        : `${codeOf(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${codeOf(active.id)} was cancelled.`,
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= ids.length) return;
    onReorder(arrayMove(ids, from, to));
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move a design, press space or enter, use the arrow keys, then press space or enter again.',
        },
      }}
    >
      <SortableContext
        items={ids}
        strategy={rectSortingStrategy}
        disabled={!canReorder || selecting}
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {designs.map((d, i) => (
            <DesignCard
              key={d.id}
              design={d}
              index={i}
              total={designs.length}
              canReorder={canReorder && !selecting}
              selecting={selecting}
              selected={selected.has(d.id)}
              onToggleSelect={() => onToggleSelect(d.id)}
              onOpen={() => onOpen(d.id)}
              onMove={(to) => move(i, to)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function DesignCard({
  design,
  index,
  total,
  canReorder,
  selecting,
  selected,
  onToggleSelect,
  onOpen,
  onMove,
}: {
  design: Design;
  index: number;
  total: number;
  canReorder: boolean;
  selecting: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  onOpen: () => void;
  onMove: (to: number) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: design.id,
    disabled: !canReorder,
  });
  const name = `${design.code} ${design.title}`;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'no-callout relative flex flex-col overflow-hidden rounded-lg border bg-card shadow-xs',
        isDragging && 'z-10 scale-[1.03] shadow-xl ring-2 ring-brand-to',
        selected && 'ring-2 ring-foreground',
      )}
    >
      <button
        type="button"
        onClick={selecting ? onToggleSelect : onOpen}
        className="relative block aspect-[4/5] w-full overflow-hidden bg-muted text-left"
        aria-label={selecting ? `${selected ? 'Deselect' : 'Select'} ${name}` : `Edit ${name}`}
        aria-pressed={selecting ? selected : undefined}
      >
        <AssetImage
          asset={design.image}
          alt=""
          sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 46vw"
        />
        <span className="absolute top-2 right-2 flex flex-col items-end gap-1">
          {!design.published ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-bold text-white">
              <EyeOff className="size-3" aria-hidden /> Hidden
            </span>
          ) : null}
          {design.featured ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2 py-0.5 text-[11px] font-bold text-black">
              <Star className="size-3 fill-current" aria-hidden /> Featured
            </span>
          ) : null}
        </span>
      </button>

      {selecting ? (
        <span className="pointer-events-none absolute top-2 left-2 rounded-md bg-card/90 p-1 shadow">
          <Checkbox checked={selected} tabIndex={-1} aria-hidden />
        </span>
      ) : canReorder ? (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder ${name}`}
          className="absolute top-2 left-2 grid size-10 touch-none place-items-center rounded-md bg-card/90 text-foreground shadow hover:bg-card"
        >
          <GripVertical className="size-5" aria-hidden />
        </button>
      ) : null}

      <div className="flex items-center gap-1 p-2">
        <div className="min-w-0 flex-1 px-1">
          <p className="text-xs font-extrabold tracking-wide text-muted-foreground">
            {design.code}
          </p>
          <p className="truncate text-sm font-semibold">{design.title}</p>
        </div>
        {canReorder ? (
          <>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Move ${design.code} earlier`}
              disabled={index === 0}
              onClick={() => onMove(index - 1)}
            >
              <ArrowUp aria-hidden />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Move ${design.code} later`}
              disabled={index === total - 1}
              onClick={() => onMove(index + 1)}
            >
              <ArrowDown aria-hidden />
            </Button>
          </>
        ) : !selecting ? (
          <Button size="icon-sm" variant="ghost" aria-label={`Edit ${name}`} onClick={onOpen}>
            <Pencil aria-hidden />
          </Button>
        ) : null}
      </div>
    </li>
  );
}
