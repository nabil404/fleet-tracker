import type { InvitedUser, Member, User, UserList } from '@tracker/types/users';
import { z } from 'zod';
import { pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';
import { phoneNumberSchema } from '@/common/phone-number';
import { COMPANY_ROLES, INVITED_ROLES } from '../company/roles';
import { depotSchema } from '../depots/depot.schema';

const time = z.iso.datetime();

const person = {
  id: z.string().describe('Stays the same when the person accepts their invitation.'),
  name: z.string(),
  email: z.string().describe('What they sign in with. It never changes.'),
  phoneNumber: z.string().nullable(),
  role: z.enum(COMPANY_ROLES),
  depots: z
    .array(depotSchema)
    .nullable()
    .describe('The only depots the person may change. Null is every depot, as for every admin.'),
};

const memberSchema = z
  .object({
    ...person,
    status: z.enum(['active', 'suspended']),
    joinedAt: time,
    lastActiveAt: time.nullable().describe('Null when it was never recorded.'),
    twoStepOn: z.boolean(),
  })
  .meta({ id: 'Member' }) satisfies z.ZodType<Member>;

const invitedUserSchema = z
  .object({
    ...person,
    status: z.enum(['invited', 'inviteExpired']),
    invitedBy: z.string(),
  })
  .meta({ id: 'InvitedUser' }) satisfies z.ZodType<InvitedUser>;

export const userSchema = z
  .discriminatedUnion('status', [memberSchema, invitedUserSchema])
  .meta({ id: 'User' }) satisfies z.ZodType<User>;

export const userListSchema = pageSchema(userSchema)
  .extend({
    counts: z
      .object({ all: z.int(), active: z.int(), invited: z.int(), suspended: z.int() })
      .describe('How many match the other parameters, whatever show says.'),
  })
  .meta({ id: 'UserList' }) satisfies z.ZodType<UserList>;

const depotOrAll = z.union([z.uuid(), z.literal('all')]);

export const userQuerySchema = z.object({
  ...pageQuery,
  q: searchText.optional().describe('Part of the name or the email.'),
  show: z
    .enum(['active', 'invited', 'suspended'])
    .optional()
    .describe('invited: also those whose link has expired.'),
  role: z.enum(INVITED_ROLES).optional().describe('admin: also the owner.'),
  depotId: z
    .union([depotOrAll, z.array(depotOrAll).max(100)])
    .transform((ids) => [ids].flat())
    .optional()
    .describe(
      'People set to this depot. Repeat it for more than one. all: those who may change every depot.',
    ),
});
export type UserQuery = z.infer<typeof userQuerySchema>;

const details = {
  name: z.string().trim().min(1).max(100),
  phoneNumber: phoneNumberSchema.nullable().optional(),
  role: z.enum(INVITED_ROLES),
  depotIds: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .nullable()
    .describe('The only depots the person may change. Null for every depot, as for an admin.'),
};
export const newUserSchema = z
  .object({ ...details, email: z.email().max(320).toLowerCase() })
  .meta({ id: 'NewUser' });
export type NewUser = z.infer<typeof newUserSchema>;

export const userChangesSchema = z
  .object(details)
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'UserChanges' });
export type UserChanges = z.infer<typeof userChangesSchema>;

export const newOwnerSchema = z
  .object({ password: z.string().max(128).describe('Of the owner, who is signed in.') })
  .meta({ id: 'NewOwner' });
