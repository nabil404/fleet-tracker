import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SelectField } from '@/components/form/select-field';
import { FieldGrid } from '@/components/form/text-field';
import { Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import { showRefusal } from '@/lib/fleet-problems';
import { PhoneNumberField } from '../components/PhoneFields';
import { SetupFrame } from '../components/SetupFrame';
import { trackerForm } from '../lib/tracker-form';
import { useCreateTracker } from '../queries';

const route = getRouteApi('/_app/trackers/new');
const FORM = 'add-tracker';
/** Only the first can be chosen yet. */
const DEVICES = ['traccar', 'fmb920', 'wired', 'plug'] as const;

/** Step 1. The tracker exists from Next on, so leaving a later step loses nothing. */
export function AddTrackerPage() {
  const { t } = useTranslation(['trackers', 'common']);
  const { vehicle } = route.useSearch();
  const navigate = useNavigate();
  const create = useCreateTracker();
  const { formState, handleSubmit, register, setError } = useForm({
    resolver: zodResolver(trackerForm),
    defaultValues: { phoneNumber: '' },
  });
  const discardCheck = useDiscardCheck(formState.isDirty, t('discard.new'));

  const save = handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: ({ id }) =>
        void navigate({
          to: '/trackers/$trackerId/setup',
          params: { trackerId: id },
          search: { step: 'app', vehicle },
          // Back must not lead to a form that adds the same phone again.
          replace: true,
          ignoreBlocker: true,
        }),
      onError: (error) => showRefusal(error, ['phoneNumber'], setError),
    }),
  );

  return (
    <SetupFrame
      step="phone"
      actions={
        <Button type="submit" form={FORM} busy={create.isPending}>
          {t(create.isPending ? 'common:form.saving' : 'form.next')}
        </Button>
      }
    >
      <Panel aria-label={t('form.phone')}>
        <PanelHead title={t('form.phone')} note={t('form.phoneIntro')} />
        <form id={FORM} noValidate onSubmit={save}>
          <FieldGrid>
            <SelectField
              label={t('form.device')}
              value="traccar"
              options={DEVICES.map((device) => ({
                id: device,
                label: t(`form.devices.${device}`),
                disabled: device !== 'traccar',
              }))}
              hint={t('form.deviceHint')}
              onPick={() => {}}
            />
            <PhoneNumberField
              error={formState.errors.phoneNumber?.message}
              {...register('phoneNumber')}
            />
          </FieldGrid>
        </form>
      </Panel>
      {discardCheck}
    </SetupFrame>
  );
}
