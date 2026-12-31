import { useId } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Panel, PanelHead } from '../components/Panel';
import { FieldGrid, PhoneNumberField } from '../components/PhoneFields';
import { SetupFrame } from '../components/SetupFrame';
import { useDiscardCheck } from '../hooks/use-discard-check';
import { phoneSchema } from '../lib/phone-schema';
import { formProblem, phoneProblem } from '../lib/problems';
import { showProblem } from '../lib/tracker-text';
import { useCreateTracker } from '../queries';

const FORM = 'add-tracker';
/** Only the first can be chosen yet. */
const DEVICES = ['traccar', 'fmb920', 'wired', 'plug'] as const;

/** Step 1. The tracker exists from Next on, so leaving a later step loses nothing. */
export function AddTrackerPage() {
  const { t } = useTranslation('trackers');
  const navigate = useNavigate();
  const deviceId = useId();
  const create = useCreateTracker();
  const { formState, handleSubmit, register } = useForm({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phoneNumber: '' },
  });
  const discardCheck = useDiscardCheck(formState.isDirty, t('discard.new'));

  const save = handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: ({ id }) =>
        void navigate({
          to: '/trackers/$trackerId/setup',
          params: { trackerId: id },
          search: { step: 'app' },
          // Back must not lead to a form that adds the same phone again.
          replace: true,
          ignoreBlocker: true,
        }),
      onError: (error) => {
        if (!phoneProblem(error)) showProblem(error);
      },
    }),
  );

  return (
    <SetupFrame
      step="phone"
      actions={
        <Button type="submit" form={FORM} disabled={create.isPending}>
          {t('form.next')}
        </Button>
      }
    >
      <Panel aria-label={t('form.phone')}>
        <PanelHead title={t('form.phone')} note={t('form.phoneIntro')} />
        <form id={FORM} noValidate onSubmit={save}>
          <FieldGrid>
            <Field>
              <FieldLabel htmlFor={deviceId}>{t('form.device')}</FieldLabel>
              <NativeSelect id={deviceId} defaultValue="traccar">
                {DEVICES.map((device) => (
                  <NativeSelectOption key={device} value={device} disabled={device !== 'traccar'}>
                    {t(`form.devices.${device}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldDescription>{t('form.deviceHint')}</FieldDescription>
            </Field>
            <PhoneNumberField
              problem={formProblem(formState.errors.phoneNumber) ?? phoneProblem(create.error)}
              {...register('phoneNumber', { onChange: () => create.reset() })}
            />
          </FieldGrid>
        </form>
      </Panel>
      {discardCheck}
    </SetupFrame>
  );
}
