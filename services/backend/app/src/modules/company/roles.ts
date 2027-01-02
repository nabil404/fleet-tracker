import type { CompanyRole, InvitedRole } from '@tracker/types/company';
import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';

const access = createAccessControl(defaultStatements);
const noPermission = access.newRole({});

/** Better Auth's own /organization routes are closed. Our roles are in @tracker/types/access. */
export const roles = {
  owner: noPermission,
  admin: noPermission,
  manager: noPermission,
  dispatcher: noPermission,
} satisfies Record<CompanyRole, unknown>;

export const COMPANY_ROLES = Object.keys(roles) as CompanyRole[];

export const INVITED_ROLES = ['admin', 'manager', 'dispatcher'] as const satisfies InvitedRole[];
