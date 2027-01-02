import { useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MultiPicker } from '@/components/form/search-picker';
import { allDepots, depotNameQuery, depotsQuery, toggled, type Choice } from '@/lib/choices';

/**
 * Limits a list to some depots. `ofPeople` also offers All Depots, for those who may change them
 * all. Without a choice it then says Any Depot.
 */
export function DepotFilter({
  depotIds = [],
  ofPeople = false,
  onPick,
}: {
  depotIds: string[] | undefined;
  ofPeople?: boolean;
  /** Undefined for no limit. */
  onPick: (depotIds: string[] | undefined) => void;
}) {
  const { t } = useTranslation();
  /** What is ticked while the list is open. The address cannot tell all of them from none. */
  const [ticked, setTicked] = useState<Choice[] | null>(null);
  const also = ofPeople ? [allDepots()] : [];
  // Only reads what the open list has loaded.
  const { data: every } = useQuery({ ...depotsQuery(''), enabled: false });
  const known = [allDepots(), ...(every?.choices ?? [])];
  const names = useQueries({
    queries: depotIds.map((id) => ({
      ...depotNameQuery(id),
      enabled: !known.some((each) => each.id === id),
    })),
  });
  const inAddress = depotIds.map(
    (id, i) =>
      known.find((each) => each.id === id) ?? {
        id,
        label: names[i].data?.name ?? t('depotFilter.label'),
      },
  );

  const isAll = (choices: Choice[]) =>
    !!every &&
    !every.more &&
    [...also, ...every.choices].every(({ id }) => choices.some((each) => each.id === id));
  const picked = ticked ?? inAddress;
  const allPicked = !!ticked && isAll(ticked);

  const pick = (choice: Choice | null) => {
    const next = choice ? toggled(picked, choice) : [];
    setTicked(next);
    // All of them is no limit, which also finds what has no depot.
    onPick(next.length === 0 || isAll(next) ? undefined : next.map(({ id }) => id));
  };

  return (
    <MultiPicker
      label={t('depotFilter.label')}
      hideLabel
      none={t(ofPeople ? 'depotFilter.any' : 'depotFilter.all')}
      canPickNone
      picked={picked}
      allPicked={allPicked}
      text={
        allPicked
          ? undefined
          : picked.length > 1
            ? t('depotFilter.count', { count: picked.length })
            : picked[0]?.label
      }
      also={also}
      query={depotsQuery}
      onPick={pick}
      onClose={() => setTicked(null)}
    />
  );
}
