import { mayManage } from '@tracker/types/access';
import type { CompanyRole } from '@tracker/types/company';
import { CodedException } from '@/common/errors/coded.exception';

type Person = { id: string; role: CompanyRole };

/**
 * `details` is the name and phone number. `access` is everything else: the role, the depots,
 * the invitation, and whether the person can sign in.
 */
export type ChangeOf = 'details' | 'access';

/** Refuses a change to `target` that `actor` may not make. An admin is the actor. */
export function requireMayChange(actor: Person, target: Person, change: ChangeOf): void {
  if (actor.id === target.id) {
    if (change === 'details') return;
    throw new CodedException(403, 'OWN_ACCESS_LOCKED', 'You cannot change your own access');
  }
  requireMayGive(actor, target.role);
}

/** Refuses to give someone a role, or to change a person who has it. */
export function requireMayGive(actor: Pick<Person, 'role'>, role: CompanyRole): void {
  if (mayManage(actor.role, role)) return;
  throw new CodedException(403, 'OWNER_ONLY', 'Only the owner can change a fleet admin');
}
