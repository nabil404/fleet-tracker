import { createAccessControl } from 'better-auth/plugins/access';
import { defaultStatements } from 'better-auth/plugins/organization/access';
import type { CompanyRole } from '@tracker/types/company';

const access = createAccessControl(defaultStatements);

/** What each role may do through Better Auth's /organization routes. */
export const roles = {
  owner: access.newRole({
    organization: ['update'],
    member: ['create', 'update', 'delete'],
    invitation: ['create', 'cancel'],
  }),
  dispatcher: access.newRole({}),
  viewer: access.newRole({}),
} satisfies Record<CompanyRole, unknown>;

export const COMPANY_ROLES = Object.keys(roles) as CompanyRole[];

export const isCompanyRole = (role: unknown): role is CompanyRole =>
  COMPANY_ROLES.includes(role as CompanyRole);
