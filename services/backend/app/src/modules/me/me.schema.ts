import type { Me } from '@tracker/types/company';
import type { Device, DeviceList, Security } from '@tracker/types/me';
import { PASSWORD_MAX_LENGTH } from '@tracker/types/password';
import { z } from 'zod';
import { pageQuery, pageSchema } from '@/common/pagination/pagination';
import { phoneNumberSchema } from '@/common/phone-number';
import { COMPANY_ROLES } from '../company/roles';
import { depotSchema } from '../depots/depot.schema';

export const meSchema = z
  .object({
    user: z.object({
      id: z.uuid(),
      name: z.string(),
      email: z.string(),
      phoneNumber: z.string().nullable(),
      photoUrl: z.string().nullable().describe('Changes with the photo.'),
    }),
    company: z.object({ id: z.uuid(), name: z.string() }),
    role: z.enum(COMPANY_ROLES),
    depots: z
      .array(depotSchema)
      .nullable()
      .describe('The only depots the person may change, or null for every depot.'),
  })
  .meta({ id: 'Me' }) satisfies z.ZodType<Me>;

export const profileChangesSchema = z
  .object({ name: z.string().trim().min(1).max(100), phoneNumber: phoneNumberSchema.nullable() })
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'ProfileChanges' });
export type ProfileChanges = z.infer<typeof profileChangesSchema>;

export const securitySchema = z
  .object({
    passwordChangedAt: z.iso
      .datetime()
      .nullable()
      .describe('Also set when the account is made. Null for an account without a password.'),
    twoStepOn: z.boolean(),
  })
  .meta({ id: 'Security' }) satisfies z.ZodType<Security>;

export const newPasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
    newPassword: z
      .string()
      .max(PASSWORD_MAX_LENGTH)
      .describe('Not one of the last ten. @tracker/types/password has the other rules.'),
  })
  .meta({ id: 'NewPassword' });
export type NewPassword = z.infer<typeof newPasswordSchema>;

const deviceSchema = z
  .object({
    id: z.uuid(),
    browser: z.string().nullable().describe('Such as Chrome. Null when it is not known.'),
    system: z.string().nullable().describe('Such as Windows. An iPad can say that it is a Mac.'),
    lastActiveAt: z.iso.datetime(),
    current: z.boolean().describe('Whether it is the one that asks.'),
  })
  .meta({ id: 'Device' }) satisfies z.ZodType<Device>;
export const deviceListSchema = pageSchema(deviceSchema).meta({
  id: 'DeviceList',
}) satisfies z.ZodType<DeviceList>;
export const deviceQuerySchema = z.object(pageQuery);
