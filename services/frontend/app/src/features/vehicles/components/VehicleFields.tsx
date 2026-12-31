import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { FleetVehicle, Paper, PaperKind } from '@tracker/types/vehicles';
import { useWatch, type Control, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FileButton } from '@/components/form/file-button';
import { FormPicker } from '@/components/form/form-picker';
import { SelectField } from '@/components/form/select-field';
import { FieldGrid, TextField } from '@/components/form/text-field';
import { Panel, PanelHead } from '@/components/panel';
import { NativeSelectOption } from '@/components/ui/native-select';
import { depotsQuery, driversFor, spareTrackersQuery, type Choice } from '@/lib/choices';
import { expiryStatus, expiryTone, paperText } from '@/lib/expiry';
import { toneText } from '@/lib/tone';
import { VEHICLE_TYPES } from '../lib/search';
import { PAPER_KINDS, type VehicleForm } from '../lib/vehicle-form';
import { nextNameQuery } from '../queries';

type FormControl = Control<VehicleForm, unknown, unknown>;
type Form = Pick<
  UseFormReturn<VehicleForm, unknown, unknown>,
  'register' | 'resetField' | 'setValue' | 'formState'
> & { control: FormControl };
type Props = { form: Form; vehicle: FleetVehicle | undefined };

export function DetailsFields({ form, vehicle }: Props) {
  const { t } = useTranslation('vehicles');
  const { control, register, formState } = form;
  const { errors } = formState;
  return (
    <Panel aria-label={t('form.details')}>
      {!vehicle && <SuggestedName form={form} />}
      <PanelHead title={t('form.details')} />
      <FieldGrid>
        <TextField
          label={t('form.plate')}
          maxLength={30}
          error={errors.plate?.message}
          {...register('plate')}
        />
        <SelectField label={t('form.type')} error={errors.type?.message} {...register('type')}>
          <NativeSelectOption value="">{t('form.chooseType')}</NativeSelectOption>
          {VEHICLE_TYPES.map((type) => (
            <NativeSelectOption key={type} value={type}>
              {t(`types.${type}`)}
            </NativeSelectOption>
          ))}
        </SelectField>
        <TextField
          label={t('form.model')}
          maxLength={100}
          error={errors.model?.message}
          {...register('model')}
        />
        <TextField
          label={t('form.capacity')}
          inputMode="decimal"
          error={errors.capacityTonnes?.message}
          {...register('capacityTonnes')}
        />
        <FormPicker
          control={control}
          name="depot"
          label={t('form.depot')}
          none={t('form.chooseDepot')}
          query={depotsQuery}
        />
        <TextField
          label={t('form.id')}
          maxLength={50}
          readOnly={!!vehicle}
          error={errors.name?.message}
          hint={t(vehicle ? 'form.idLocked' : 'form.idHint')}
          {...register('name')}
        />
      </FieldGrid>
    </Panel>
  );
}

/** Fills in the ID for the type, until the person writes another one. */
function SuggestedName({ form: { control, formState, resetField } }: { form: Form }) {
  const type = useWatch({ control, name: 'type' });
  const { data } = useQuery({ ...nextNameQuery(type || 'truck'), enabled: type !== '' });
  const edited = !!formState.dirtyFields.name;
  const name = type ? data?.name : undefined;
  useEffect(() => {
    // As the default value, so that only another one counts as edited.
    if (name && !edited) resetField('name', { defaultValue: name });
  }, [name, edited, resetField]);
  return null;
}

export function DriverFields({ form: { control, setValue }, vehicle }: Props) {
  const { t } = useTranslation(['vehicles', 'common']);
  const [day, night] = useWatch({ control, name: ['dayDriver', 'nightDriver'] });
  const inMaintenance = !!vehicle?.maintenance;
  const field = (
    name: 'dayDriver' | 'nightDriver',
    mine: Choice | null,
    other: Choice | null,
  ) => (
    <FormPicker
      control={control}
      name={name}
      label={t(name === 'dayDriver' ? 'form.day' : 'form.night')}
      none={t('form.noDriver')}
      canPickNone
      also={other ? [other] : []}
      disabled={inMaintenance}
      hint={inMaintenance && t('form.inMaintenance')}
      query={driversFor(vehicle?.id)}
      onPick={(picked) => {
        // One driver cannot have both shifts, so picking the other one swaps them.
        const otherName = name === 'dayDriver' ? 'nightDriver' : 'dayDriver';
        if (picked && picked.id === other?.id) setValue(otherName, mine, { shouldDirty: true });
      }}
    />
  );
  return (
    <Panel aria-label={t('form.drivers')}>
      <PanelHead title={t('form.drivers')} note={t('common:form.optional')} />
      <FieldGrid>
        {field('dayDriver', day, night)}
        {field('nightDriver', night, day)}
      </FieldGrid>
    </Panel>
  );
}

export function PaperFields({ form, vehicle }: Props) {
  const { t } = useTranslation('vehicles');
  return (
    <Panel aria-label={t('form.papers')}>
      <PanelHead title={t('form.papers')} note={t('form.papersIntro')} />
      <ul className="border-t border-divider">
        {PAPER_KINDS.map((kind) => (
          <PaperField
            key={kind}
            form={form}
            kind={kind}
            saved={vehicle?.papers.find((paper) => paper.kind === kind)}
          />
        ))}
      </ul>
    </Panel>
  );
}

function PaperField({
  form: { control, register, setValue },
  kind,
  saved,
}: {
  form: Form;
  kind: PaperKind;
  saved: Paper | undefined;
}) {
  const { t } = useTranslation('vehicles');
  const [expiresOn, files] = useWatch({ control, name: [`papers.${kind}`, 'files'] });
  const name = t(`papers.${kind}`);
  const file = files[kind];
  const status = expiresOn ? expiryStatus(expiresOn) : 'missing';
  const tone = expiryTone(status);
  const note = file?.name ?? t(saved?.hasFile ? 'details.hasFile' : 'details.noFile');
  return (
    <li className="grid gap-3 border-t border-divider px-4 py-4 first:border-t-0 wide:grid-cols-[minmax(0,1fr)_auto] wide:items-start wide:px-5">
      <TextField
        label={name}
        type="date"
        hint={
          <span className={tone && toneText[tone]}>
            {expiresOn && paperText({ expiresOn, status })}
          </span>
        }
        {...register(`papers.${kind}`)}
      />
      <div className="flex min-w-0 items-center gap-3 wide:w-40 wide:flex-col wide:items-stretch wide:gap-1 wide:pt-6">
        <FileButton
          label={t('form.photoOf', { paper: name })}
          use="paper"
          onPick={(picked) => setValue('files', { ...files, [kind]: picked }, { shouldDirty: true })}
        >
          {t(file || saved?.hasFile ? 'form.replacePhoto' : 'form.addPhoto')}
        </FileButton>
        <span className="caption min-w-0 truncate text-muted-foreground" title={file?.name}>
          {note}
        </span>
      </div>
    </li>
  );
}

export function ServiceFields({ form: { register, formState } }: Props) {
  const { t } = useTranslation(['vehicles', 'common']);
  const { errors } = formState;
  return (
    <Panel aria-label={t('form.service')}>
      <PanelHead title={t('form.service')} note={t('common:form.optional')} />
      <FieldGrid>
        <TextField
          label={t('form.odometer')}
          inputMode="numeric"
          error={errors.odometerKm?.message}
          {...register('odometerKm')}
        />
        <TextField
          label={t('form.nextService')}
          inputMode="numeric"
          error={errors.nextServiceKm?.message}
          {...register('nextServiceKm')}
        />
      </FieldGrid>
    </Panel>
  );
}

export function TrackerField({ form: { control } }: Props) {
  const { t } = useTranslation(['vehicles', 'common']);
  return (
    <Panel aria-label={t('form.tracker')}>
      <PanelHead title={t('form.tracker')} note={t('common:form.optional')} />
      <FieldGrid>
        <FormPicker
          control={control}
          name="tracker"
          label={t('form.device')}
          none={t('form.noTracker')}
          canPickNone
          hint={t('form.deviceHint')}
          query={spareTrackersQuery}
        />
      </FieldGrid>
    </Panel>
  );
}
