import { useId, type ComponentProps, type HTMLInputTypeAttribute, type ReactNode } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { PermanenceHint } from './PermanenceHint';

/**
 * react-hook-form field components. Forms parse input → output with zod, so a field only
 * needs the input side of the form type.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the transformed (output) type is irrelevant to a field
export type FormControl<T extends FieldValues> = Control<T, any, any>;

interface BaseProps<T extends FieldValues> {
  control: FormControl<T>;
  name: FieldPath<T>;
  label: ReactNode;
  description?: ReactNode;
  className?: string;
  disabled?: boolean;
}

export function FieldShell({
  id,
  label,
  description,
  error,
  children,
  footer,
  className,
}: {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  error?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {description ? (
        <p id={`${id}-desc`} className="-mt-0.5 text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
      {footer}
    </div>
  );
}

function describedBy(id: string, description: unknown, error: unknown) {
  return (
    [description ? `${id}-desc` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') ||
    undefined
  );
}

export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  className,
  disabled,
  type = 'text',
  placeholder,
  maxLength,
  inputMode,
  autoComplete,
  permanence = type === 'text',
  transform,
}: BaseProps<T> & {
  type?: HTMLInputTypeAttribute;
  placeholder?: string;
  maxLength?: number;
  inputMode?: ComponentProps<'input'>['inputMode'];
  autoComplete?: string;
  /** Show the soft "temporary tattoos only" hint (default for plain text). */
  permanence?: boolean;
  /** Adjust the typed value before storing it (e.g. upper-case a coupon code). */
  transform?: (value: string) => string;
}) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name });
  const value =
    typeof field.value === 'string' ? field.value : field.value == null ? '' : String(field.value);
  return (
    <FieldShell
      id={id}
      label={label}
      description={description}
      error={fieldState.error?.message}
      className={className}
      footer={permanence ? <PermanenceHint value={value} /> : null}
    >
      <Input
        id={id}
        name={field.name}
        ref={fieldRef}
        value={value}
        onChange={(e) => field.onChange(transform ? transform(e.target.value) : e.target.value)}
        onBlur={field.onBlur}
        type={type}
        placeholder={placeholder}
        maxLength={maxLength}
        inputMode={inputMode}
        autoComplete={autoComplete ?? 'off'}
        disabled={disabled}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={describedBy(id, description, fieldState.error)}
      />
    </FieldShell>
  );
}

export function TextAreaField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  className,
  disabled,
  rows = 3,
  maxLength,
  placeholder,
  permanence = true,
}: BaseProps<T> & {
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  permanence?: boolean;
}) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name });
  const value = typeof field.value === 'string' ? field.value : '';
  return (
    <FieldShell
      id={id}
      label={label}
      description={description}
      error={fieldState.error?.message}
      className={className}
      footer={
        <div className="flex items-start justify-between gap-3">
          {permanence ? <PermanenceHint value={value} /> : <span />}
          {maxLength ? (
            <span
              className={cn(
                'ml-auto shrink-0 text-xs tabular-nums text-muted-foreground',
                value.length > maxLength && 'font-bold text-destructive',
              )}
            >
              {value.length}/{maxLength}
            </span>
          ) : null}
        </div>
      }
    >
      <Textarea
        id={id}
        name={field.name}
        ref={fieldRef}
        value={value}
        onChange={(e) => field.onChange(e.target.value)}
        onBlur={field.onBlur}
        rows={rows}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={describedBy(id, description, fieldState.error)}
      />
    </FieldShell>
  );
}

/** Whole numbers that may be left empty (stored as null). */
export function NumberField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  className,
  disabled,
  min,
  max,
  suffix,
}: BaseProps<T> & { min?: number; max?: number; suffix?: string }) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name });
  const value = field.value === null || field.value === undefined ? '' : String(field.value);
  return (
    <FieldShell
      id={id}
      label={label}
      description={description}
      error={fieldState.error?.message}
      className={className}
    >
      <div className="flex items-center gap-2">
        <Input
          id={id}
          name={field.name}
          ref={fieldRef}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(e) => {
            const raw = e.target.value.trim();
            field.onChange(raw === '' ? null : Number(raw));
          }}
          onBlur={field.onBlur}
          disabled={disabled}
          className="max-w-32"
          aria-invalid={fieldState.invalid || undefined}
          aria-describedby={describedBy(id, description, fieldState.error)}
        />
        {suffix ? <span className="text-[15px] text-muted-foreground">{suffix}</span> : null}
      </div>
    </FieldShell>
  );
}

export function SwitchField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  className,
  disabled,
}: BaseProps<T>) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
  } = useController({ control, name });
  return (
    <div className={cn('flex items-start justify-between gap-4 rounded-md py-1', className)}>
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        {description ? (
          <p id={`${id}-desc`} className="mt-0.5 text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <Switch
        id={id}
        ref={fieldRef}
        checked={Boolean(field.value)}
        onCheckedChange={(v) => field.onChange(v)}
        onBlur={field.onBlur}
        disabled={disabled}
        aria-describedby={description ? `${id}-desc` : undefined}
      />
    </div>
  );
}

export function SelectField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  className,
  disabled,
  options,
}: BaseProps<T> & { options: ReadonlyArray<{ value: string; label: string }> }) {
  const id = useId();
  const {
    field: { ref: fieldRef, ...field },
    fieldState,
  } = useController({ control, name });
  return (
    <FieldShell
      id={id}
      label={label}
      description={description}
      error={fieldState.error?.message}
      className={className}
    >
      <NativeSelect
        id={id}
        name={field.name}
        ref={fieldRef}
        value={typeof field.value === 'string' ? field.value : ''}
        onChange={(e) => field.onChange(e.target.value)}
        onBlur={field.onBlur}
        disabled={disabled}
        aria-invalid={fieldState.invalid || undefined}
        aria-describedby={describedBy(id, description, fieldState.error)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
    </FieldShell>
  );
}
