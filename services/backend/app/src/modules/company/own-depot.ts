import { CodedException } from '@/common/errors/coded.exception';
import type { ActiveCompany } from './memberships';

/**
 * Refuses a change to something in a depot that is not one of the person's own. Call it in the
 * transaction of the change, with the depot from there. Null is something without a depot.
 */
export function requireOwnDepot(
  { depotIds: own }: Pick<ActiveCompany, 'depotIds'>,
  depotId: string | null,
): void {
  if (own === null || (depotId !== null && own.includes(depotId))) return;
  throw new CodedException(403, 'DEPOT_NOT_ALLOWED', 'You can only change your own depots');
}
