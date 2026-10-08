import { TriangleAlert } from 'lucide-react';
import { findPermanenceWording, PERMANENCE_WARNING } from '@vichitra/shared';
import { cn } from '@/lib/utils';

/**
 * Soft warning under a text field when the wording implies permanence ("forever",
 * "lifetime", "never fades"…). Vichitra Ink only does temporary tattoos. Never blocks saving.
 */
export function PermanenceHint({ value, className }: { value: unknown; className?: string }) {
  if (typeof value !== 'string' || !value) return null;
  const hits = findPermanenceWording(value);
  if (!hits.length) return null;
  const phrases = [...new Set(hits.map((h) => h.phrase.toLowerCase()))];
  return (
    <p
      role="status"
      className={cn('flex items-start gap-1.5 text-sm font-medium text-warning', className)}
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {PERMANENCE_WARNING} <span className="text-foreground/80">(“{phrases.join('”, “')}”)</span>
      </span>
    </p>
  );
}
