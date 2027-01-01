import type { Depot } from '@tracker/types/depots';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { depotsQuery } from '@/lib/choices';
import { FormPicker } from './form-picker';

/** The depot of a vehicle or driver. Someone with a depot of their own cannot choose another. */
export function DepotField<T extends FieldValues>({
  control,
  name,
  own,
  isNew,
}: {
  control: Control<T, unknown, unknown>;
  name: Path<T>;
  own: Depot | null;
  isNew: boolean;
}) {
  const { t } = useTranslation();
  return (
    <FormPicker
      control={control}
      name={name}
      label={t('depotField.label')}
      none={t('depotField.choose')}
      disabled={!!own}
      hint={own && t(isNew ? 'depotField.own' : 'depotField.locked')}
      query={depotsQuery}
    />
  );
}
