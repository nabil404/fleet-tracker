import { useId, type ComponentProps } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

type FieldProps = ComponentProps<'input'> & { label: string; invalid?: boolean };

export function TextField({ label, invalid = false, ...input }: FieldProps) {
  const id = useId();
  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} aria-invalid={invalid} {...input} />
    </Field>
  );
}

export function CheckField({
  label,
  checked,
  invalid = false,
  onChange,
}: {
  label: string;
  checked: boolean;
  invalid?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="body flex cursor-pointer items-start gap-2">
      <Checkbox
        className="mt-0.5"
        checked={checked}
        aria-invalid={invalid}
        onCheckedChange={(next) => onChange(next === true)}
      />
      {label}
    </label>
  );
}
