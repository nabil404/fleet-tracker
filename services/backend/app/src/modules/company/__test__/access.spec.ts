import { mayEdit, mayView, type Area } from '@tracker/types/access';
import { COMPANY_ROLES } from '../roles';

/** As on the Start Here page of the design. */
it.each<[Area, string[], string[]]>([
  ['fleet', ['owner', 'admin', 'manager', 'dispatcher'], ['owner', 'admin', 'manager']],
  [
    'transit',
    ['owner', 'admin', 'manager', 'dispatcher'],
    ['owner', 'admin', 'manager', 'dispatcher'],
  ],
  ['depots', ['owner', 'admin', 'manager', 'dispatcher'], ['owner', 'admin']],
  ['reports', ['owner', 'admin', 'manager'], ['owner', 'admin', 'manager']],
  ['users', ['owner', 'admin'], ['owner', 'admin']],
  ['admins', ['owner', 'admin'], ['owner']],
])('gives each role its access to %s', (area, view, edit) => {
  expect(COMPANY_ROLES.filter((role) => mayView(role, area))).toEqual(view);
  expect(COMPANY_ROLES.filter((role) => mayEdit(role, area))).toEqual(edit);
});
