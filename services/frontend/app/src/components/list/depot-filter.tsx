import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { SearchPicker } from '@/components/form/search-picker';
import { allDepots, ALL_DEPOTS, depotNameQuery, depotsQuery } from '@/lib/choices';

/**
 * Limits a list to one depot. `ofPeople` also offers All Depots, for those who may change them
 * all. Without a choice it then says Any Depot.
 */
export function DepotFilter({
  depotId,
  ofPeople = false,
  onPick,
}: {
  depotId: string | undefined;
  ofPeople?: boolean;
  onPick: (depotId: string | undefined) => void;
}) {
  const { t } = useTranslation();
  const isOne = !!depotId && depotId !== ALL_DEPOTS;
  const { data: depot } = useQuery({ ...depotNameQuery(depotId ?? ''), enabled: isOne });
  const one = depotId ? { id: depotId, label: depot?.name ?? t('depotFilter.label') } : null;
  return (
    <SearchPicker
      label={t('depotFilter.label')}
      hideLabel
      none={t(ofPeople ? 'depotFilter.any' : 'depotFilter.all')}
      canPickNone
      value={depotId === ALL_DEPOTS ? allDepots() : one}
      also={ofPeople ? [allDepots()] : []}
      query={depotsQuery}
      onPick={(choice) => onPick(choice?.id)}
    />
  );
}
