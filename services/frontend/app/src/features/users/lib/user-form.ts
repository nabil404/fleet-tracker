import { isAdmin } from '@tracker/types/access';
import type { InvitedRole } from '@tracker/types/company';
import type { User } from '@tracker/types/users';
import { z } from 'zod';
import i18n from '@/i18n';
import type { resources } from '@/i18n/resources';
import { ALL_DEPOTS, allDepots, depotChoice, type Choice } from '@/lib/choices';
import { optionalPhoneSchema } from '@/lib/phone-number';
import { ROLES } from './search';

type ProblemKey = keyof (typeof resources)['en']['users']['problems'];
export const problem = (key: Exclude<ProblemKey, 'depotRemoved'>) => ({
  error: () => i18n.t(`users:problems.${key}`),
});

/** Whether the form asks for the depots. An admin always has every depot. */
export const hasDepots = (role: InvitedRole | ''): boolean => role !== '' && role !== 'admin';

export const userForm = z
  .object({
    name: z.string().trim().min(1, problem('name')),
    email: z.string().trim().pipe(z.email(problem('email'))),
    phoneNumber: optionalPhoneSchema,
    role: z.enum(['', ...ROLES]).refine((role) => role !== '', problem('role')),
    /** One or more depots, or only All Depots. Empty for an admin, and before there is a role. */
    depots: z.custom<Choice[]>(),
  })
  .refine(({ role, depots }) => !hasDepots(role) || depots.length > 0, {
    path: ['depots'],
    // Also while another field has a problem.
    when: () => true,
    ...problem('depots'),
  });
/** What the fields hold. The empty role is gone after the check. */
export type UserForm = z.input<typeof userForm>;

/** The fields that a refusal of the API can be about. */
export const REFUSED_FIELDS = ['name', 'email', 'phoneNumber'] as const;

export const formOf = (user?: User): UserForm => ({
  name: user?.name ?? '',
  email: user?.email ?? '',
  phoneNumber: user?.phoneNumber ?? '',
  role: !user ? '' : isAdmin(user.role) ? 'admin' : user.role,
  // An admin who gets another role starts without depots, so that someone chooses them.
  depots: !user || isAdmin(user.role) ? [] : (user.depots?.map(depotChoice) ?? [allDepots()]),
});

/** The email is only for an invitation. It never changes. */
export const bodyOf = ({ name, phoneNumber, role, depots }: UserForm) => ({
  name,
  phoneNumber: phoneNumber || null,
  role,
  depotIds:
    role === 'admin' || depots.some(({ id }) => id === ALL_DEPOTS)
      ? null
      : depots.map(({ id }) => id),
});
export type UserBody = ReturnType<typeof bodyOf>;
