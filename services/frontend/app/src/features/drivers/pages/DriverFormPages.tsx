import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import type { Driver } from '@tracker/types/drivers';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { DepotField } from '@/components/form/depot-field';
import { FormBar } from '@/components/form/form-bar';
import { FormColumns, FormEnd, FormNote } from '@/components/form/form-page';
import { FormPicker } from '@/components/form/form-picker';
import { FormPlaceholder } from '@/components/form/form-placeholder';
import { FormSelect } from '@/components/form/form-select';
import { FieldGrid, TextField } from '@/components/form/text-field';
import { Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/auth';
import { useSearchText } from '@/hooks/search-text';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import { dayVehiclesFor } from '@/lib/choices';
import { expiryStatus, expiryTone, licenseText } from '@/lib/expiry';
import { problemText, showProblem, showRefusal } from '@/lib/fleet-problems';
import { changesOf } from '@/lib/form';
import { showDone, showFailed } from '@/lib/toast';
import { toneText } from '@/lib/tone';
import { PhotoField } from '../components/PhotoField';
import { DriverFormSkeleton } from '../components/Skeletons';
import {
  bodyOf,
  driverForm,
  formOf,
  LICENSE_TYPES,
  REFUSED_FIELDS,
  type DriverForm,
} from '../lib/driver-form';
import {
  driverQuery,
  useCreateDriver,
  useRemoveDriver,
  useSavePhoto,
  useUpdateDriver,
} from '../queries';

const route = getRouteApi('/_app/drivers/$driverId/edit');
const FORM = 'driver';

export function AddDriverPage() {
  return <DriverFormPage />;
}

export function EditDriverPage() {
  const { t } = useTranslation('drivers');
  const { driverId } = route.useParams();
  const { data: driver, error } = useQuery(driverQuery(driverId));
  const { lockedTo } = useAccess();
  const depot = driver && lockedTo(driver.depot.id);
  if (!driver || depot) {
    return (
      <FormPlaceholder
        to="/drivers"
        list={t('title')}
        title={t('edit')}
        error={error}
        locked={depot && t('onlyIn', { depot })}
        skeleton={<DriverFormSkeleton />}
      />
    );
  }
  return <DriverFormPage key={driverId} driver={driver} />;
}

/** Without a driver it adds one. */
function DriverFormPage({ driver }: { driver?: Driver }) {
  const { t } = useTranslation(['drivers', 'common']);
  const navigate = useNavigate();
  const { setText } = useSearchText();
  const { ownDepots } = useAccess();
  const create = useCreateDriver();
  const update = useUpdateDriver(driver?.id ?? '');
  const savePhoto = useSavePhoto();
  // What the person saw when the form opened, or saved since. The query can bring newer values.
  const [before, setBefore] = useState(() => formOf(driver, ownDepots));
  const form = useForm({ resolver: zodResolver(driverForm), defaultValues: before });
  const { errors, isDirty, isSubmitting } = form.formState;
  const discardCheck = useDiscardCheck(
    isDirty,
    driver ? t('discard.edit', { name: driver.name }) : t('discard.new'),
  );

  async function saveRecord(values: DriverForm): Promise<Driver | undefined> {
    try {
      if (!driver) return await create.mutateAsync(bodyOf(values));
      const changes = changesOf(bodyOf(before), bodyOf(values));
      return Object.keys(changes).length > 0 ? await update.mutateAsync(changes) : driver;
    } catch (error) {
      showRefusal<DriverForm>(error as Error, REFUSED_FIELDS, form.setError);
      return undefined;
    }
  }

  const save = form.handleSubmit(async (values) => {
    const saved = await saveRecord(values);
    if (!saved) return;
    const { id, name } = saved;
    const { photo } = values;
    try {
      if (photo) await savePhoto.mutateAsync({ id, photo });
    } catch (error) {
      showFailed(t('done.photoFailed', { name, why: problemText(error as Error) }));
      if (!driver) {
        void navigate({
          to: '/drivers/$driverId/edit',
          params: { driverId: id },
          replace: true,
          ignoreBlocker: true,
        });
        return;
      }
      // The next Save sends only the photo again.
      const rest = { ...values, photo: null };
      setBefore(rest);
      form.reset(rest);
      form.setValue('photo', photo, { shouldDirty: true });
      return;
    }
    if (!driver || isDirty) showDone(t(driver ? 'done.saved' : 'done.added', { name }));
    // A search could hide the new driver.
    if (!driver) setText('');
    void navigate({ to: '/drivers', search: { driver: id }, ignoreBlocker: true });
  });

  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar
        to="/drivers"
        list={t('title')}
        title={driver ? t('editTitle', { name: driver.name }) : t('add')}
      >
        <Button type="submit" form={FORM} busy={isSubmitting}>
          {isSubmitting
            ? t(driver ? 'common:form.saving' : 'common:form.adding')
            : t(driver ? 'common:form.save' : 'add')}
        </Button>
      </FormBar>
      <FormNote errors={errors} />
      <form id={FORM} noValidate onSubmit={save}>
        <FormColumns
          busy={isSubmitting}
          left={
            <>
              <PhotoField control={form.control} saved={driver?.photoUrl ?? null} />
              <Panel aria-label={t('form.personal')}>
                <PanelHead title={t('form.personal')} />
                <FieldGrid>
                  <TextField
                    label={t('form.name')}
                    maxLength={100}
                    error={errors.name?.message}
                    {...form.register('name')}
                  />
                  <TextField
                    label={t('form.phone')}
                    type="tel"
                    error={errors.phoneNumber?.message}
                    {...form.register('phoneNumber')}
                  />
                  <DepotField
                    control={form.control}
                    name="depot"
                    own={ownDepots}
                    isNew={!driver}
                  />
                  <TextField
                    label={t('form.emergencyContact')}
                    type="tel"
                    error={errors.emergencyContact?.message}
                    {...form.register('emergencyContact')}
                  />
                </FieldGrid>
              </Panel>
            </>
          }
          right={
            <>
              <Panel aria-label={t('form.license')}>
                <PanelHead title={t('form.license')} />
                <FieldGrid>
                  <FormSelect
                    control={form.control}
                    name="licenseType"
                    label={t('form.licenseType')}
                    options={[
                      { id: '', label: t('form.chooseType') },
                      ...LICENSE_TYPES.map((type) => ({ id: type, label: t(`license.${type}`) })),
                    ]}
                  />
                  <TextField
                    label={t('form.licenseNumber')}
                    maxLength={50}
                    error={errors.licenseNumber?.message}
                    {...form.register('licenseNumber')}
                  />
                  <TextField
                    label={t('form.expiry')}
                    type="date"
                    error={errors.licenseExpiresOn?.message}
                    hint={<LicenseHint control={form.control} />}
                    {...form.register('licenseExpiresOn')}
                  />
                </FieldGrid>
              </Panel>
              <Panel aria-label={t('form.vehicleToday')}>
                <PanelHead title={t('form.vehicleToday')} note={t('common:form.optional')} />
                <FieldGrid>
                  <DayVehicleField control={form.control} driver={driver} />
                </FieldGrid>
              </Panel>
            </>
          }
        />
      </form>
      {driver && <RemoveDriver driver={driver} />}
      {discardCheck}
    </div>
  );
}

type FormControl = Control<DriverForm, unknown, unknown>;

/** What the chosen date means, such as "Expires in 6 days". */
function LicenseHint({ control }: { control: FormControl }) {
  const expiresOn = useWatch({ control, name: 'licenseExpiresOn' });
  if (!expiresOn) return null;
  const status = expiryStatus(expiresOn);
  const tone = expiryTone(status);
  return <span className={tone && toneText[tone]}>{licenseText({ expiresOn, status })}</span>;
}

/** Only a driver who is there, and does not drive at night, can get a vehicle for the day. */
function DayVehicleField({ control, driver }: { control: FormControl; driver?: Driver }) {
  const { t } = useTranslation('drivers');
  const { ownDepots } = useAccess();
  const atNight = driver?.assignment?.shift === 'night' ? driver.assignment.vehicle.name : undefined;
  const away = driver && (driver.duty === 'onLeave' || driver.duty === 'absent');
  const why = atNight
    ? t('form.nightDriver', { vehicle: atNight })
    : away && t('form.away', { duty: t(`duty.${driver.duty}`) });
  return (
    <FormPicker
      control={control}
      name="dayVehicle"
      label={t('form.dayVehicle')}
      none={t('form.noVehicle')}
      canPickNone
      disabled={!!why}
      hint={why}
      query={dayVehiclesFor(driver?.id, ownDepots)}
    />
  );
}

function RemoveDriver({ driver }: { driver: Driver }) {
  const { t } = useTranslation(['drivers', 'common']);
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const remove = useRemoveDriver(driver);
  const { name, assignment } = driver;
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
        text={
          assignment
            ? t('remove.textAssigned', {
                vehicle: assignment.vehicle.name,
                shift: t(`shifts.${assignment.shift}`),
              })
            : t('remove.text')
        }
        yes={t('remove.button')}
        no={t('common:form.cancel')}
        onYes={() => {
          setAsking(false);
          remove.mutate(undefined, {
            onSuccess: () =>
              void navigate({
                from: '/drivers',
                to: '/drivers',
                search: (search) => ({ ...search, driver: undefined }),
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
