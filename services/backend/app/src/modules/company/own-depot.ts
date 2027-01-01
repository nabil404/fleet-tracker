import { CodedException } from '@/common/errors/coded.exception';
import type { ActiveCompany } from './memberships';

/**
 * Refuses a change to something in a depot that is not the person's own. Call it in the
 * transaction of the change, with the depot from there. Null is something without a depot.
 */
export function requireOwnDepot(
  { depotId: own }: Pick<ActiveCompany, 'depotId'>,
  depotId: string | null,
): void {
  if (own === null || own === depotId) return;
  throw new CodedException(403, 'DEPOT_NOT_ALLOWED', 'You can only change your own depot');
}
