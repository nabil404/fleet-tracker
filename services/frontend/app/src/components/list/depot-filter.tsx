import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SearchPicker } from '@/components/form/search-picker';
import { depotNameQuery, depotsQuery } from '@/lib/choices';

/** Limits a list to one depot. */
export function DepotFilter({
  depotId,
  onPick,
}: {
  depotId: string | undefined;
  onPick: (depotId: string | undefined) => void;
}) {
  const { t } = useTranslation();
  const { data: depot } = useQuery({ ...depotNameQuery(depotId ?? ''), enabled: !!depotId });
  return (
    <SearchPicker
      label={t('depotFilter.label')}
      hideLabel
      none={t('depotFilter.all')}
      canPickNone
      value={depotId ? { id: depotId, label: depot?.name ?? t('depotFilter.label') } : null}
      query={depotsQuery}
      onPick={(choice) => onPick(choice?.id)}
    />
  );
}
