import logoMarkUrl from '@vichitra/shared/assets/brand/logo-mark.svg?url';
import { CATEGORY_META, type CategoryId } from '@vichitra/shared';
import { cn } from '@/lib/utils';

/** Bundled default brand mark (the owner can upload the real logo in Settings › Brand). */
export function BrandMark({ className }: { className?: string }) {
  return <img src={logoMarkUrl} alt="" aria-hidden className={cn('size-9 shrink-0', className)} />;
}

export const DEFAULT_LOGO_URL = logoMarkUrl;

/**
 * Category chip in the category's own colours: the dark theme background with its
 * text-safe accent (the same pair the public site uses, so contrast is guaranteed).
 */
export function CategoryChip({
  category,
  label,
  className,
}: {
  category: CategoryId;
  label?: string;
  className?: string;
}) {
  const meta = CATEGORY_META[category];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold',
        className,
      )}
      style={{ backgroundColor: meta.themeColor, color: meta.accent }}
    >
      <span
        aria-hidden
        className="size-1.5 rounded-full"
        style={{ backgroundColor: meta.accent }}
      />
      {label ?? meta.defaultName}
    </span>
  );
}
