import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, ChevronDown, EyeOff, GripVertical, Plus, Trash } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { SettingsDoc } from '@vichitra/shared';
import { SwitchField, TextAreaField, TextField } from '@/components/form/fields';
import { Button } from '@/components/ui/button';
import { Badge, Card, Notice } from '@/components/ui/misc';
import { newFaqId } from '@/lib/ids';
import { cn } from '@/lib/utils';
import { SectionForm } from '../SectionForm';
import type { SectionProps } from './basic';

const FaqForm = z.object({ faq: SettingsDoc.shape.faq });
type FaqIn = z.input<typeof FaqForm>;
const MAX_FAQ = 30;

export function FaqSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={FaqForm}
      pick={(s) => ({ faq: s.faq })}
      apply={(d, v) => {
        d.faq = v.faq;
      }}
      sections={['faq']}
      label="Questions & answers"
      issuePrefix={[]}
    >
      {({ form, values }) => <FaqList form={form} values={values} />}
    </SectionForm>
  );
}

function SortableRow({ id, children }: { id: string; children: (handle: ReactNode) => ReactNode }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground hover:bg-muted"
      aria-label="Drag to reorder"
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-5" aria-hidden />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('rounded-lg border bg-card', isDragging && 'relative z-10 shadow-lg')}
    >
      {children(handle)}
    </li>
  );
}

/** Sortable FAQ list (drag, keyboard or ↑/↓). Rows expand to edit; `keyName` keeps rhf off the items' own `id`. */
function FaqList({
  form,
  values,
}: {
  form: UseFormReturn<FaqIn, unknown, z.output<typeof FaqForm>>;
  values: FaqIn;
}) {
  const faq = useFieldArray({ control: form.control, name: 'faq', keyName: 'key' });
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = faq.fields.map((f) => f.key);
  /** Open rows are tracked by the FAQ item's own id (stable across reorders). */
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    faq.move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  const add = () => {
    const id = newFaqId();
    faq.append({ id, q: '', a: '', visible: true });
    setOpen((prev) => new Set(prev).add(id));
  };

  return (
    <>
      <Notice tone="info">
        Drag ⋮⋮ (or use the arrows) to change the order. Tap a question to edit it.
      </Notice>
      <Card className="p-2 sm:p-3">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul className="space-y-2">
              {faq.fields.map((item, i) => {
                const v = values.faq?.[i];
                const isOpen = open.has(v?.id ?? item.key);
                const hasError = Boolean(form.formState.errors.faq?.[i]);
                return (
                  <SortableRow key={item.key} id={item.key}>
                    {(handle) => (
                      <div>
                        <div className="flex items-center gap-1 p-1.5">
                          {handle}
                          <button
                            type="button"
                            className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left"
                            aria-expanded={isOpen}
                            onClick={() => toggle(v?.id ?? item.key)}
                          >
                            <span
                              className={cn(
                                'min-w-0 flex-1 truncate font-semibold',
                                hasError && 'text-destructive',
                              )}
                            >
                              {v?.q || 'New question'}
                            </span>
                            {v?.visible === false ? (
                              <Badge>
                                <EyeOff aria-hidden /> Hidden
                              </Badge>
                            ) : null}
                            <ChevronDown
                              className={cn(
                                'size-5 shrink-0 transition-transform',
                                isOpen && 'rotate-180',
                              )}
                              aria-hidden
                            />
                          </button>
                        </div>
                        {isOpen || hasError ? (
                          <div className="space-y-4 border-t p-3">
                            <TextField
                              control={form.control}
                              name={`faq.${i}.q`}
                              label="Question"
                              maxLength={200}
                            />
                            <TextAreaField
                              control={form.control}
                              name={`faq.${i}.a`}
                              label="Answer"
                              rows={4}
                              maxLength={1500}
                            />
                            <SwitchField
                              control={form.control}
                              name={`faq.${i}.visible`}
                              label="Show on the website"
                            />
                            <div className="flex flex-wrap gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={i === 0}
                                onClick={() => faq.move(i, i - 1)}
                              >
                                <ArrowUp aria-hidden /> Up
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={i === faq.fields.length - 1}
                                onClick={() => faq.move(i, i + 1)}
                              >
                                <ArrowDown aria-hidden /> Down
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="ml-auto text-destructive"
                                onClick={() => faq.remove(i)}
                              >
                                <Trash aria-hidden /> Delete
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </SortableRow>
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>
        {faq.fields.length === 0 ? (
          <p className="p-3 text-muted-foreground">No questions yet.</p>
        ) : null}
      </Card>
      {faq.fields.length < MAX_FAQ ? (
        <Button onClick={add}>
          <Plus aria-hidden /> Add a question
        </Button>
      ) : null}
    </>
  );
}
