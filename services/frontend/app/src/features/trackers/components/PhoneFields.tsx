import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/components/form/text-field';

export function PhoneNumberField(props: Omit<ComponentProps<typeof TextField>, 'label' | 'hint'>) {
  const { t } = useTranslation('trackers');
  return <TextField label={t('form.phoneNumber')} hint={t('form.phoneHint')} type="tel" {...props} />;
}

/** Only to read. The API makes the number. */
export function TrackerNumberField({ number }: { number: string }) {
  const { t } = useTranslation('trackers');
  return <TextField label={t('form.number')} hint={t('form.numberHint')} readOnly value={number} />;
}
