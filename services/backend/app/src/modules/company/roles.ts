import type { CompanyRole, InvitedRole } from '@tracker/types/company';
import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';

const access = createAccessControl(defaultStatements);
const admin = access.newRole({ organization: ['update'] });
const noPermission = access.newRole({});

/** What each role may do through the /organization routes of Better Auth that are open. */
export const roles = {
  owner: admin,
  admin,
  manager: noPermission,
  dispatcher: noPermission,
} satisfies Record<CompanyRole, unknown>;

export const COMPANY_ROLES = Object.keys(roles) as CompanyRole[];

export const INVITED_ROLES = ['admin', 'manager', 'dispatcher'] as const satisfies InvitedRole[];
