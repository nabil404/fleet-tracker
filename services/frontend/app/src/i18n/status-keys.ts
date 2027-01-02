import type { CompanyRole } from '@tracker/types/company';
import type { PasswordRuleCode } from '@tracker/types/password';

/** Translation keys for the codes that the API and the shared types use. */
export const roleKeys = {
  owner: 'common:roles.owner',
  admin: 'common:roles.admin',
  manager: 'common:roles.manager',
  dispatcher: 'common:roles.dispatcher',
} as const satisfies Record<CompanyRole, string>;

/** In the common namespace. */
export const passwordRuleKeys = {
  MIN_LENGTH: 'passwordRules.minLength',
  MISSING_NUMBER: 'passwordRules.number',
  MISSING_SYMBOL: 'passwordRules.symbol',
} as const satisfies Record<PasswordRuleCode, string>;
