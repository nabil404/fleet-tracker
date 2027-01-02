import type { Depot } from '@tracker/types/depots';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { depotsQuery, ownDepotsQuery } from '@/lib/choices';
import { FormPicker } from './form-picker';

/** The depot of a vehicle or driver. Someone with depots of their own can only choose those. */
export function DepotField<T extends FieldValues>({
  control,
  name,
  own,
  isNew,
}: {
  control: Control<T, unknown, unknown>;
  name: Path<T>;
  /** Null is every depot. */
  own: Depot[] | null;
  isNew: boolean;
}) {
  const { t } = useTranslation();
  const onlyOne = own?.length === 1;
  const hint = onlyOne
    ? t(isNew ? 'depotField.own' : 'depotField.locked')
    : own && t('depotField.ownOnly');
  return (
    <FormPicker
      control={control}
      name={name}
      label={t('depotField.label')}
      none={t('depotField.choose')}
      disabled={onlyOne}
      hint={hint}
      query={own ? ownDepotsQuery(own) : depotsQuery}
    />
  );
}
