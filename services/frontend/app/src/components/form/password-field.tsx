import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';

/** A password with a button that shows it. */
export function PasswordField({
  label,
  error,
  invalid = !!error,
  action,
  ...input
}: ComponentProps<'input'> & {
  label: string;
  /** What is wrong, under the field. */
  error?: string;
  /** For a page that says what is wrong somewhere else. */
  invalid?: boolean;
  /** At the end of the label, such as "Forgot password?". */
  action?: ReactNode;
}) {
  const { t } = useTranslation();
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
          aria-describedby={`${id}-problem`}
          {...input}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="sm"
            aria-label={t(shown ? 'password.hideLabel' : 'password.showLabel')}
            onClick={() => setShown(!shown)}
          >
            {t(shown ? 'password.hide' : 'password.show')}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {error && <FieldError id={`${id}-problem`}>{error}</FieldError>}
    </Field>
  );
}
