import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { Tracker } from '@tracker/types/trackers';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { FormBar } from '@/components/form/form-bar';
import { FormPlaceholder } from '@/components/form/form-placeholder';
import { FieldGrid } from '@/components/form/text-field';
import { Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import { showProblem, showRefusal } from '@/lib/fleet-problems';
import { showDone } from '@/lib/toast';
import { trackerNumber } from '@/lib/tracker-number';
import { PhoneNumberField, TrackerNumberField } from '../components/PhoneFields';
import { TrackerFormSkeleton } from '../components/Skeletons';
import { useTrackerLock } from '../hooks/use-tracker-lock';
import { trackerForm } from '../lib/tracker-form';
import { trackerQuery, useRemoveTracker, useRenewNumber, useUpdateTracker } from '../queries';

const route = getRouteApi('/_app/trackers/$trackerId/edit');
const FORM = 'edit-tracker';

export function EditTrackerPage() {
  const { t } = useTranslation('trackers');
  const { trackerId } = route.useParams();
  const { data: tracker, error } = useQuery(trackerQuery(trackerId));
  const lockOf = useTrackerLock();
  const depot = tracker && lockOf(tracker);
  if (!tracker || depot) {
    return (
      <FormPlaceholder
        to="/trackers"
        list={t('title')}
        title={t('edit')}
        error={error}
        locked={depot && t('onlyIn', { depot })}
        skeleton={<TrackerFormSkeleton />}
      />
    );
  }
  return <EditForm key={trackerId} tracker={tracker} />;
}

function EditForm({ tracker }: { tracker: Tracker }) {
  const { t } = useTranslation(['trackers', 'common']);
  const { id, numberEnd, vehicle } = tracker;
  const number = trackerNumber(tracker);
  const navigate = route.useNavigate();
  const [asking, setAsking] = useState<'renew' | 'remove'>();
  const update = useUpdateTracker(id);
  const renew = useRenewNumber(id);
  const remove = useRemoveTracker(tracker);
  const busy = update.isPending || renew.isPending || remove.isPending;
  const { formState, handleSubmit, register, reset, setError } = useForm({
    resolver: zodResolver(trackerForm),
    defaultValues: { phoneNumber: tracker.phoneNumber ?? '' },
  });
  const changed = formState.isDirty;
  const discardCheck = useDiscardCheck(changed, t('discard.edit', { number }));

  const showWhy = (error: Error) => showRefusal(error, ['phoneNumber'], setError);
  const close = () => void navigate({ to: '/trackers', search: { tracker: id }, ignoreBlocker: true });

  const save = handleSubmit((values) => {
    if (!changed) return close();
    update.mutate(values, {
      onSuccess: () => {
        showDone(t('done.saved', { number: numberEnd }));
        close();
      },
      onError: showWhy,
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
      onError: showWhy,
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
      <FormBar to="/trackers" list={t('title')} title={t('editTitle', { number })}>
        <Button type="submit" form={FORM} disabled={busy} busy={update.isPending}>
          {t(update.isPending ? 'common:form.saving' : 'common:form.save')}
        </Button>
      </FormBar>
      <div className="flex flex-col items-start gap-3 p-3 *:w-full wide:p-0">
        <Panel aria-label={t('form.phone')} className="max-w-180">
          <PanelHead title={t('form.phone')} />
          <form id={FORM} noValidate onSubmit={save}>
            <FieldGrid>
              <PhoneNumberField
                error={formState.errors.phoneNumber?.message}
                {...register('phoneNumber')}
              />
              <TrackerNumberField number={number} />
            </FieldGrid>
          </form>
        </Panel>
        <Panel aria-label={t('security.title')} className="max-w-180">
          <PanelHead title={t('security.title')} />
          <div className="flex flex-wrap items-center gap-4 p-5">
            <p className="body flex-[1_1_260px] text-muted-foreground">{t('security.text')}</p>
            <Button
              variant="secondary"
              disabled={busy}
              busy={renew.isPending}
              onClick={() => setAsking('renew')}
            >
              {t('security.renew')}
            </Button>
          </div>
        </Panel>
        <div className="py-2">
          <Button
            variant="secondary"
            className="text-destructive"
            disabled={busy}
            busy={remove.isPending}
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
        no={t('common:form.cancel')}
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
        no={t('common:form.cancel')}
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
