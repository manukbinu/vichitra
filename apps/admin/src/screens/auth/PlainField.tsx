import { useId, type ComponentProps, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Simple labelled input for the sign-in screens (no react-hook-form needed there). */
export function PlainField({
  label,
  hint,
  ...props
}: ComponentProps<'input'> & { label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** 6-digit authenticator code input (numeric keypad + OTP autofill on phones). */
export function CodeField({
  value,
  onChange,
  label = '6-digit code',
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  return (
    <PlainField
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      required
      className="text-center font-mono text-2xl tracking-[0.4em]"
      placeholder="••••••"
    />
  );
}
