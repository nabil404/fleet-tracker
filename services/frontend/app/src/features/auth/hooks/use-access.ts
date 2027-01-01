import { getRouteApi } from '@tanstack/react-router';
import { mayEdit, type Area } from '@tracker/types/access';

const route = getRouteApi('/_app');

/** What the person may change. The API refuses the rest too. */
export function useAccess() {
  const { role, depot: ownDepot } = route.useLoaderData();
  /**
   * The name of the only depot they may change, for something in another one. Undefined when
   * the depot is no obstacle, also for a person who changes nothing in any depot.
   */
  const lockedTo = (depotId: string | null | undefined): string | undefined =>
    mayEdit(role, 'fleet') && ownDepot && ownDepot.id !== depotId ? ownDepot.name : undefined;
  return {
    /** Null is every depot. */
    ownDepot,
    mayEdit: (area: Area) => mayEdit(role, area),
    lockedTo,
  };
}
