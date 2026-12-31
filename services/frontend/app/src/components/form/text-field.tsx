import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from 'cn';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** The fields of a panel, side by side when there is room. */
export function FieldGrid(props: ComponentProps<'div'>) {
  return <div className="grid gap-4 px-4 pb-4 wide:grid-cols-2 wide:px-5 wide:pt-1 wide:pb-5" {...props} />;
}

/** A label, a text input, and under it what is wrong and a hint. */
export function TextField({
  label,
  error,
  hint,
  className,
  ...input
}: ComponentProps<'input'> & { label: string; error?: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        autoComplete="off"
        aria-invalid={!!error}
        aria-describedby={`${id}-problem ${id}-hint`}
        className={cn(input.readOnly && 'border-border bg-card text-muted-foreground', className)}
        {...input}
      />
      {error && <FieldError id={`${id}-problem`}>{error}</FieldError>}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  );
}
