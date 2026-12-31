import { useId, type ComponentProps } from 'react';
import { cn } from 'cn';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { NativeSelect } from '@/components/ui/native-select';

/** A label and a short list, with its options as children. For a long list use SearchPicker. */
export function SelectField({
  label,
  hideLabel = false,
  error,
  hint,
  ...select
}: ComponentProps<'select'> & {
  label: string;
  /** Only for a screen reader, when the first option says enough. */
  hideLabel?: boolean;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </FieldLabel>
      <NativeSelect
        id={id}
        aria-invalid={!!error}
        aria-describedby={`${id}-problem ${id}-hint`}
        {...select}
      />
      {error && <FieldError id={`${id}-problem`}>{error}</FieldError>}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  );
}
