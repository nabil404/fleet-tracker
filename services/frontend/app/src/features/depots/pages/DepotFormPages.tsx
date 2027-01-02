import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import type { DepotDetails } from '@tracker/types/depots';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { FormBar } from '@/components/form/form-bar';
import { FormColumns, FormEnd, FormNote } from '@/components/form/form-page';
import { FormPlaceholder } from '@/components/form/form-placeholder';
import { TextField } from '@/components/form/text-field';
import { Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import { depotInUseText } from '@/lib/depot-in-use';
import { showProblem, showRefusal } from '@/lib/fleet-problems';
import { changesOf } from '@/lib/form';
import { showDone } from '@/lib/toast';
import { LocationFields } from '../components/LocationFields';
import { DepotFormSkeleton } from '../components/Skeletons';
import { bodyOf, depotForm, formOf } from '../lib/depot-form';
import { depotQuery, useCreateDepot, useRemoveDepot, useUpdateDepot } from '../queries';

const route = getRouteApi('/_app/depots/$depotId/edit');
const FORM = 'depot';

export function AddDepotPage() {
  return <DepotFormPage />;
}

export function EditDepotPage() {
  const { t } = useTranslation('depots');
  const { depotId } = route.useParams();
  const { data: depot, error } = useQuery(depotQuery(depotId));
  if (!depot) {
    return (
      <FormPlaceholder
        to="/depots"
        list={t('title')}
        title={t('edit')}
        error={error}
        skeleton={<DepotFormSkeleton />}
      />
    );
  }
  return <DepotFormPage key={depotId} depot={depot} />;
}

/** Without a depot it adds one. */
function DepotFormPage({ depot }: { depot?: DepotDetails }) {
  const { t } = useTranslation(['depots', 'common']);
  const navigate = useNavigate();
  const create = useCreateDepot();
  const update = useUpdateDepot(depot?.id ?? '');
  const saving = create.isPending || update.isPending;
  // What the person saw when the form opened. The query can bring a newer depot later.
  const [before] = useState(() => formOf(depot));
  const form = useForm({ resolver: zodResolver(depotForm), defaultValues: before });
  const { errors, isDirty } = form.formState;
  const discardCheck = useDiscardCheck(
    isDirty,
    depot ? t('discard.edit', { name: depot.name }) : t('discard.new'),
  );

  /** Opens the list at this depot. A search could hide a new one. */
  const close = (id: string) =>
    void navigate({
      from: '/depots',
      to: '/depots',
      search: ({ q }) => ({ q: depot && q, depot: id }),
      ignoreBlocker: true,
    });
  const save = form.handleSubmit((values) => {
    const body = bodyOf(values);
    const answers = {
      onSuccess: ({ id, name }: DepotDetails) => {
        showDone(t(depot ? 'done.saved' : 'done.added', { name }));
        close(id);
      },
      onError: (error: Error) =>
        showRefusal(error, ['name', 'address', 'latitude', 'longitude'], form.setError),
    };
    if (!depot) return create.mutate(body, answers);
    const changes = changesOf(bodyOf(before), body);
    if (Object.keys(changes).length === 0) return close(depot.id);
    update.mutate(changes, answers);
  });

  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar
        to="/depots"
        list={t('title')}
        title={depot ? t('editTitle', { name: depot.name }) : t('add')}
      >
        <Button type="submit" form={FORM} busy={saving}>
          {saving
            ? t(depot ? 'common:form.saving' : 'common:form.adding')
            : t(depot ? 'common:form.save' : 'add')}
        </Button>
      </FormBar>
      <FormNote errors={errors} />
      <form id={FORM} noValidate onSubmit={save}>
        <FormColumns
          busy={saving}
          left={
            <Panel aria-label={t('form.details')}>
              <PanelHead title={t('form.details')} />
              <div className="flex flex-col gap-4 px-4 pb-4 wide:px-5 wide:pt-1 wide:pb-5">
                <TextField
                  label={t('form.name')}
                  maxLength={100}
                  error={errors.name?.message}
                  {...form.register('name')}
                />
                <TextField
                  label={t('form.address')}
                  maxLength={200}
                  error={errors.address?.message}
                  {...form.register('address')}
                />
              </div>
            </Panel>
          }
          right={<LocationFields form={form} />}
        />
      </form>
      {depot && <RemoveDepot depot={depot} />}
      {discardCheck}
    </div>
  );
}

function RemoveDepot({ depot }: { depot: DepotDetails }) {
  const { t } = useTranslation(['depots', 'common']);
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const remove = useRemoveDepot(depot);
  const inUse = depot.vehicleCount + depot.driverCount > 0;

  return (
    <FormEnd>
      <Button
        variant="secondary"
        className="text-destructive"
        disabled={inUse}
        busy={remove.isPending}
        onClick={() => setAsking(true)}
      >
        {t('remove.button')}
      </Button>
      {inUse && <span className="caption text-muted-foreground">{depotInUseText(depot)}</span>}
      <ConfirmPopup
        open={asking}
        title={t('remove.title', { name: depot.name })}
        text={t('remove.text')}
        yes={t('remove.button')}
        no={t('common:form.cancel')}
        onYes={() => {
          setAsking(false);
          remove.mutate(undefined, {
            onSuccess: () =>
              void navigate({
                from: '/depots',
                to: '/depots',
                search: ({ q }) => ({ q }),
                replace: true,
                ignoreBlocker: true,
              }),
            onError: showProblem,
          });
        }}
        onNo={() => setAsking(false)}
      />
    </FormEnd>
  );
}
