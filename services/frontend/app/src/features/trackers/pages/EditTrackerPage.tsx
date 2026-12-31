import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { Tracker } from '@tracker/types/trackers';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { showDone } from '@/lib/toast';
import { ConfirmPopup } from '../components/ConfirmPopup';
import { FormBar } from '../components/FormBar';
import { EmptyPanel, Panel, PanelHead } from '../components/Panel';
import { FieldGrid, PhoneNumberField, TrackerNumberField } from '../components/PhoneFields';
import { useDiscardCheck } from '../hooks/use-discard-check';
import { phoneSchema } from '../lib/phone-schema';
import { formProblem, phoneProblem } from '../lib/problems';
import { problemText, shortNumber, showProblem } from '../lib/tracker-text';
import { trackerQuery, useRemoveTracker, useRenewNumber, useUpdateTracker } from '../queries';

const route = getRouteApi('/_app/trackers/$trackerId/edit');
const FORM = 'edit-tracker';

export function EditTrackerPage() {
  const { t } = useTranslation('trackers');
  const { trackerId } = route.useParams();
  const { data: tracker, error } = useQuery(trackerQuery(trackerId));
  if (!tracker) {
    return (
      <div className="flex flex-col wide:gap-3">
        <FormBar title={t('edit')} />
        <Panel className="m-3 wide:m-0">
          <EmptyPanel text={error ? problemText(error) : t('loading')} />
        </Panel>
      </div>
    );
  }
  return <EditForm key={trackerId} tracker={tracker} />;
}

function EditForm({ tracker }: { tracker: Tracker }) {
  const { t } = useTranslation('trackers');
  const { id, number, vehicle } = tracker;
  const navigate = route.useNavigate();
  const [asking, setAsking] = useState<'renew' | 'remove'>();
  const update = useUpdateTracker(id);
  const renew = useRenewNumber(id);
  const remove = useRemoveTracker(tracker);
  const busy = update.isPending || renew.isPending || remove.isPending;
  const { formState, handleSubmit, register, reset } = useForm({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phoneNumber: tracker.phoneNumber ?? '' },
  });
  const changed = formState.isDirty;
  const discardCheck = useDiscardCheck(changed, t('discard.edit', { number }));

  const showOther = (error: Error) => {
    if (!phoneProblem(error)) showProblem(error);
  };
  const close = () => void navigate({ to: '/trackers', search: { tracker: id }, ignoreBlocker: true });

  const save = handleSubmit((values) => {
    if (!changed) return close();
    update.mutate(values, {
      onSuccess: () => {
        showDone(t('done.saved', { number: shortNumber(number) }));
        close();
      },
      onError: showOther,
    });
  });

  const makeNumber = () =>
    renew.mutate(undefined, {
      onSuccess: () => {
        showDone(t('done.renewed'));
        void navigate({
          to: '/trackers/$trackerId/setup',
          params: { trackerId: id },
          search: { step: 'app' },
          ignoreBlocker: true,
        });
      },
      onError: showProblem,
    });
  // Making a number leaves this page, so it saves the phone number first.
  const saveAndMakeNumber = handleSubmit((values) =>
    update.mutate(values, {
      onSuccess: () => {
        reset(values);
        makeNumber();
      },
      onError: showOther,
    }),
  );

  const removeIt = () =>
    remove.mutate(undefined, {
      onSuccess: () =>
        void navigate({
          to: '/trackers',
          search: (search) => ({ ...search, tracker: undefined }),
          replace: true,
          ignoreBlocker: true,
        }),
      onError: showProblem,
    });

  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar title={t('editTitle', { number })}>
        <Button type="submit" form={FORM} disabled={busy}>
          {t('form.save')}
        </Button>
      </FormBar>
      <div className="flex flex-col items-start gap-3 p-3 *:w-full wide:p-0">
        <Panel aria-label={t('form.phone')} className="max-w-180">
          <PanelHead title={t('form.phone')} />
          <form id={FORM} noValidate onSubmit={save}>
            <FieldGrid>
              <PhoneNumberField
                problem={formProblem(formState.errors.phoneNumber) ?? phoneProblem(update.error)}
                {...register('phoneNumber', { onChange: () => update.reset() })}
              />
              <TrackerNumberField number={number} />
            </FieldGrid>
          </form>
        </Panel>
        <Panel aria-label={t('security.title')} className="max-w-180">
          <PanelHead title={t('security.title')} />
          <div className="flex flex-wrap items-center gap-4 p-5">
            <p className="body flex-[1_1_260px] text-muted-foreground">{t('security.text')}</p>
            <Button variant="secondary" disabled={busy} onClick={() => setAsking('renew')}>
              {t('security.renew')}
            </Button>
          </div>
        </Panel>
        <div className="py-2">
          <Button
            variant="secondary"
            className="text-destructive"
            disabled={busy}
            onClick={() => setAsking('remove')}
          >
            {t('security.remove')}
          </Button>
        </div>
      </div>
      <ConfirmPopup
        open={asking === 'renew'}
        title={t('renew.title')}
        text={vehicle ? t('renew.textLinked', { vehicle: vehicle.name }) : t('renew.text')}
        yes={t('security.renew')}
        no={t('form.cancel')}
        onYes={() => {
          setAsking(undefined);
          if (changed) void saveAndMakeNumber();
          else makeNumber();
        }}
        onNo={() => setAsking(undefined)}
      />
      <ConfirmPopup
        open={asking === 'remove'}
        title={t('remove.title')}
        text={vehicle ? t('remove.textLinked', { vehicle: vehicle.name }) : t('remove.text')}
        yes={t('security.remove')}
        no={t('form.cancel')}
        onYes={() => {
          setAsking(undefined);
          removeIt();
        }}
        onNo={() => setAsking(undefined)}
      />
      {discardCheck}
    </div>
  );
}
