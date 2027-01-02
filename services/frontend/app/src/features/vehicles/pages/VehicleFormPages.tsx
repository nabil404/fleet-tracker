import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import type { PaperKind, VehicleDetails } from '@tracker/types/vehicles';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { FormBar } from '@/components/form/form-bar';
import { FormColumns, FormEnd, FormNote } from '@/components/form/form-page';
import { FormPlaceholder } from '@/components/form/form-placeholder';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/auth';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import { problemText, showProblem, showRefusal } from '@/lib/fleet-problems';
import { showDone, showFailed } from '@/lib/toast';
import { VehicleFormSkeleton } from '../components/Skeletons';
import {
  DetailsFields,
  DriverFields,
  PaperFields,
  ServiceFields,
  TrackerField,
} from '../components/VehicleFields';
import {
  bodyOf,
  formOf,
  PAPER_KINDS,
  REFUSED_FIELDS,
  vehicleChanges,
  vehicleForm,
  type VehicleForm,
} from '../lib/vehicle-form';
import {
  useCreateVehicle,
  useRemoveVehicle,
  useSavePaper,
  useUpdateVehicle,
  vehicleQuery,
} from '../queries';

const route = getRouteApi('/_app/vehicles/$vehicleId/edit');
const FORM = 'vehicle';

export function AddVehiclePage() {
  return <VehicleFormPage />;
}

export function EditVehiclePage() {
  const { t } = useTranslation('vehicles');
  const { vehicleId } = route.useParams();
  const { data: vehicle, error } = useQuery(vehicleQuery(vehicleId));
  const { lockedTo } = useAccess();
  const depot = vehicle && lockedTo(vehicle.depot?.id);
  if (!vehicle || depot) {
    return (
      <FormPlaceholder
        to="/vehicles"
        list={t('title')}
        title={t('edit')}
        error={error}
        locked={depot && t('onlyIn', { depot })}
        skeleton={<VehicleFormSkeleton />}
      />
    );
  }
  return <VehicleFormPage key={vehicleId} vehicle={vehicle} />;
}

/** Without a vehicle it adds one. */
function VehicleFormPage({ vehicle }: { vehicle?: VehicleDetails }) {
  const { t } = useTranslation(['vehicles', 'common']);
  const navigate = useNavigate();
  const { ownDepots } = useAccess();
  const create = useCreateVehicle();
  const update = useUpdateVehicle(vehicle?.id ?? '');
  const uploadFiles = useUploadFiles();
  // What the person saw when the form opened, or saved since. The query can bring newer values.
  const [before, setBefore] = useState(() => formOf(vehicle, ownDepots));
  const form = useForm({ resolver: zodResolver(vehicleForm), defaultValues: before });
  const { errors, isDirty, isSubmitting } = form.formState;
  const discardCheck = useDiscardCheck(
    isDirty,
    vehicle ? t('discard.edit', { name: vehicle.name }) : t('discard.new'),
  );

  async function saveRecord(values: VehicleForm): Promise<VehicleDetails | undefined> {
    try {
      if (!vehicle) return await create.mutateAsync(bodyOf(values));
      const changes = vehicleChanges(before, values);
      return Object.keys(changes).length > 0 ? await update.mutateAsync(changes) : vehicle;
    } catch (error) {
      showRefusal<VehicleForm>(error as Error, REFUSED_FIELDS, form.setError);
      return undefined;
    }
  }

  const save = form.handleSubmit(async (values) => {
    const saved = await saveRecord(values);
    if (!saved) return;
    const { id, name } = saved;
    const failed = await uploadFiles(id, values.files);
    if (failed) {
      const papers = failed.kinds.map((kind) => t(`papers.${kind}`)).join(', ');
      showFailed(t('done.filesFailed', { name, papers, why: problemText(failed.error) }));
      if (!vehicle) {
        void navigate({
          to: '/vehicles/$vehicleId/edit',
          params: { vehicleId: id },
          replace: true,
          ignoreBlocker: true,
        });
        return;
      }
      // The next Save sends only the files that failed.
      const rest: VehicleForm = { ...values, files: {} };
      setBefore(rest);
      form.reset(rest);
      const files = Object.fromEntries(failed.kinds.map((kind) => [kind, values.files[kind]]));
      form.setValue('files', files, { shouldDirty: true });
      return;
    }
    if (!vehicle || isDirty) showDone(t(vehicle ? 'done.saved' : 'done.added', { name }));
    // A search could hide the new vehicle.
    void navigate({
      from: '/vehicles',
      to: '/vehicles',
      search: ({ q }) => ({ q: vehicle && q, vehicle: id }),
      ignoreBlocker: true,
    });
  });

  const fields = { form, vehicle, ownDepots };
  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar
        to="/vehicles"
        list={t('title')}
        title={vehicle ? t('editTitle', { name: vehicle.name }) : t('add')}
      >
        <Button type="submit" form={FORM} busy={isSubmitting}>
          {isSubmitting
            ? t(vehicle ? 'common:form.saving' : 'common:form.adding')
            : t(vehicle ? 'common:form.save' : 'add')}
        </Button>
      </FormBar>
      <FormNote errors={errors} />
      <form id={FORM} noValidate onSubmit={save}>
        <FormColumns
          busy={isSubmitting}
          left={
            <>
              <DetailsFields {...fields} />
              <DriverFields {...fields} />
            </>
          }
          right={
            <>
              <PaperFields {...fields} />
              <ServiceFields {...fields} />
              <TrackerField {...fields} />
            </>
          }
        />
      </form>
      {vehicle && <RemoveVehicle vehicle={vehicle} />}
      {discardCheck}
    </div>
  );
}

/** Uploads the scans one after another, and tells which ones failed. */
function useUploadFiles() {
  const savePaper = useSavePaper();
  return async (id: string, files: VehicleForm['files']) => {
    const kinds: PaperKind[] = [];
    let error: Error | undefined;
    for (const kind of PAPER_KINDS) {
      const file = files[kind];
      if (!file) continue;
      try {
        await savePaper.mutateAsync({ id, kind, file });
      } catch (reason) {
        kinds.push(kind);
        error = reason as Error;
      }
    }
    return error && { kinds, error };
  };
}

function RemoveVehicle({ vehicle }: { vehicle: VehicleDetails }) {
  const { t } = useTranslation(['vehicles', 'common']);
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const remove = useRemoveVehicle(vehicle);
  const { name, dayDriver, nightDriver } = vehicle;
  const drivers =
    dayDriver && nightDriver
      ? t('remove.two', { day: dayDriver.name, night: nightDriver.name })
      : (dayDriver ?? nightDriver)?.name;
  return (
    <FormEnd>
      <Button
        variant="secondary"
        className="text-destructive"
        busy={remove.isPending}
        onClick={() => setAsking(true)}
      >
        {t('remove.button')}
      </Button>
      <ConfirmPopup
        open={asking}
        title={t('remove.title', { name })}
        text={drivers ? t('remove.textDrivers', { drivers }) : t('remove.text')}
        yes={t('remove.button')}
        no={t('common:form.cancel')}
        onYes={() => {
          setAsking(false);
          remove.mutate(undefined, {
            onSuccess: () =>
              void navigate({
                from: '/vehicles',
                to: '/vehicles',
                search: (search) => ({ ...search, vehicle: undefined }),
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
