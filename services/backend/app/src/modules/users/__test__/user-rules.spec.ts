import type { CompanyRole } from '@tracker/types/company';
import { requireMayChange } from '../user-rules';

const me = (role: CompanyRole) => ({ id: 'me', role });
const other = (role: CompanyRole) => ({ id: 'other', role });
const outcome = (...args: Parameters<typeof requireMayChange>) => {
  try {
    requireMayChange(...args);
    return 'allowed';
  } catch (error) {
    return (error as { code: string }).code;
  }
};

it.each<[CompanyRole, CompanyRole, string]>([
  ['owner', 'admin', 'allowed'],
  ['owner', 'manager', 'allowed'],
  ['owner', 'dispatcher', 'allowed'],
  ['admin', 'owner', 'OWNER_ONLY'],
  ['admin', 'admin', 'OWNER_ONLY'],
  ['admin', 'manager', 'allowed'],
  ['admin', 'dispatcher', 'allowed'],
])('answers for a change by the %s to another %s', (actor, target, expected) => {
  expect(outcome(me(actor), other(target), 'details')).toBe(expected);
  expect(outcome(me(actor), other(target), 'access')).toBe(expected);
});

it.each<CompanyRole>(['owner', 'admin'])('lets the %s change only their own details', (role) => {
  expect(outcome(me(role), me(role), 'details')).toBe('allowed');
  expect(outcome(me(role), me(role), 'access')).toBe('OWN_ACCESS_LOCKED');
});
