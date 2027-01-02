import { getRouteApi } from '@tanstack/react-router';
import { mayEdit, type Area } from '@tracker/types/access';
import { orList } from '@/lib/format';

const route = getRouteApi('/_app');

/** What the person may change. The API refuses the rest too. */
export function useAccess() {
  const { role, depots: ownDepots } = route.useLoaderData();
  /**
   * The names of the only depots they may change, for something in another one. Undefined when
   * the depot is no obstacle, also for a person who changes nothing in any depot.
   */
  const lockedTo = (depotId: string | null | undefined): string | undefined =>
    mayEdit(role, 'fleet') && ownDepots && !ownDepots.some(({ id }) => id === depotId)
      ? orList(ownDepots.map(({ name }) => name))
      : undefined;
  return {
    /** Null is every depot. */
    ownDepots,
    mayEdit: (area: Area) => mayEdit(role, area),
    lockedTo,
    /** Whether they may plan trips for a vehicle or driver in this depot. */
    mayPlanTrips: (depotId: string | undefined) =>
      mayEdit(role, 'transit') && (!ownDepots || ownDepots.some(({ id }) => id === depotId)),
  };
}
