import { useId, type Ref } from 'react';
import { cn } from 'cn';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export type Option<T extends string> = {
  /** Can be empty, for a first option such as "All Types". */
  id: T;
  label: string;
  disabled?: boolean;
};

/** A label and a short list. For a long list use SearchPicker. */
export function SelectField<T extends string>({
  label,
  hideLabel = false,
  value,
  options,
  disabled,
  error,
  hint,
  ref,
  onPick,
}: {
  label: string;
  /** Only for a screen reader, when the first option says enough. */
  hideLabel?: boolean;
  value: T;
  options: readonly Option<T>[];
  disabled?: boolean;
  error?: string;
  hint?: string;
  ref?: Ref<HTMLButtonElement>;
  onPick: (id: T) => void;
}) {
  const id = useId();
  const picked = options.find((option) => option.id === value)?.label;
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </FieldLabel>
      <Select value={value} onValueChange={(next) => onPick(next as T)} disabled={disabled}>
        <SelectTrigger
          ref={ref}
          id={id}
          aria-invalid={!!error}
          aria-describedby={`${id}-problem ${id}-hint`}
        >
          {/* Radix takes an empty value for nothing picked, and then shows the placeholder. */}
          <SelectValue placeholder={picked}>{picked}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id} disabled={option.disabled}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <FieldError id={`${id}-problem`}>{error}</FieldError>}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  );
}
