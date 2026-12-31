import { useId, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { Problem } from '../lib/problems';

/** The fields of a panel, side by side when there is room. */
export function FieldGrid(props: ComponentProps<'div'>) {
  return <div className="grid gap-4 px-4 pb-4 wide:grid-cols-2 wide:px-5 wide:pt-1 wide:pb-5" {...props} />;
}

export function PhoneNumberField({
  problem,
  ...input
}: ComponentProps<'input'> & { problem: Problem | undefined }) {
  const { t } = useTranslation('trackers');
  const id = useId();
  return (
    <Field data-invalid={!!problem}>
      <FieldLabel htmlFor={id}>{t('form.phoneNumber')}</FieldLabel>
      <Input
        id={id}
        type="tel"
        autoComplete="off"
        aria-invalid={!!problem}
        aria-describedby={`${id}-problem ${id}-hint`}
        {...input}
      />
      {problem && (
        <FieldError id={`${id}-problem`}>
          {t(`problems.${problem.key}`, problem.values ?? {})}
        </FieldError>
      )}
      <FieldDescription id={`${id}-hint`}>{t('form.phoneHint')}</FieldDescription>
    </Field>
  );
}

/** Only to read. The API makes the number. */
export function TrackerNumberField({ number }: { number: string }) {
  const { t } = useTranslation('trackers');
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{t('form.number')}</FieldLabel>
      <Input
        id={id}
        readOnly
        value={number}
        aria-describedby={`${id}-hint`}
        className="border-border bg-card text-muted-foreground"
      />
      <FieldDescription id={`${id}-hint`}>{t('form.numberHint')}</FieldDescription>
    </Field>
  );
}
