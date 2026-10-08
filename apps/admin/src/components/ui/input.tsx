import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** 16px text on phones so iOS does not zoom into the field. */
const fieldBase =
  'w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-foreground shadow-xs transition-[border,box-shadow] placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive aria-invalid:ring-destructive/20';

export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn(fieldBase, 'h-11', className)} {...props} />;
}

export function Textarea({ className, rows = 3, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      rows={rows}
      className={cn(fieldBase, 'min-h-20 py-2.5 leading-relaxed', className)}
      {...props}
    />
  );
}

/** Native select: the phone's own picker is the most familiar UI for the owner. */
export function NativeSelect({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select className={cn(fieldBase, 'h-11 appearance-auto pr-8', className)} {...props}>
      {children}
    </select>
  );
}
