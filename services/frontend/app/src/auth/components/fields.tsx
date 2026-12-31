import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';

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

/** `action` sits at the end of the label, such as "Forgot password?". */
export function PasswordField({
  label,
  invalid = false,
  action,
  ...input
}: FieldProps & { action?: ReactNode }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <Field data-invalid={invalid}>
      <div className="flex justify-between gap-4">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {action}
      </div>
      <InputGroup>
        <InputGroupInput
          id={id}
          type={shown ? 'text' : 'password'}
          aria-invalid={invalid}
          {...input}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="sm"
            aria-label={shown ? 'Hide password' : 'Show password'}
            onClick={() => setShown(!shown)}
          >
            {shown ? 'Hide' : 'Show'}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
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
