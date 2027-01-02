import type { CompanyRole } from './company';

/**
 * `fleet` is the vehicles, drivers and trackers. `transit` is the trips. `admins` is the users who are a fleet admin,
 * and who owns the company.
 */
export type Area = 'fleet' | 'transit' | 'depots' | 'reports' | 'users' | 'admins';

/**
 * Which roles may see and change each area. The API enforces it and the pages follow it.
 * A person's own depots can limit their changes further.
 */
export const ACCESS: Readonly<
  Record<
    Area,
    {
      readonly view: readonly CompanyRole[];
      readonly edit: readonly CompanyRole[];
    }
  >
>;

export const mayView: (role: CompanyRole, area: Area) => boolean;
export const mayEdit: (role: CompanyRole, area: Area) => boolean;

/** Whether the role is a fleet admin, as the owner is too. */
export const isAdmin: (role: CompanyRole) => role is 'owner' | 'admin';
/** Whether someone may invite, change, suspend or remove another person with the role `other`. */
export const mayManage: (role: CompanyRole, other: CompanyRole) => boolean;
