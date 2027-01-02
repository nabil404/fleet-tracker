import type { Driver, DriverList, DriverVehicle } from '@tracker/types/drivers';
import type { Page } from '@tracker/types/pagination';
import { z } from 'zod';
import { pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';
import { phoneNumberSchema } from '@/common/phone-number';
import { driverAway, licenseType, shift } from '@/db/schema';
import { depotIdsQuery, depotSchema } from '../depots/depot.schema';
import { vehicleSchema } from '../vehicles/vehicle.schema';

const time = z.iso.datetime();
export const shiftSchema = z.enum(shift.enumValues);
export const expiryStatusSchema = z
  .enum(['valid', 'expiring', 'expired'])
  .describe('expiring: within 30 days.');
export const photoUrlSchema = z
  .string()
  .nullable()
  .describe('A path at this site. It changes with the photo.');

export const driverSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    phoneNumber: z.string(),
    emergencyContact: z.string().nullable(),
    depot: depotSchema,
    license: z.object({
      type: z.enum(licenseType.enumValues),
      number: z.string(),
      expiresOn: z.iso.date(),
      status: expiryStatusSchema,
    }),
    photoUrl: photoUrlSchema,
    duty: z
      .enum(['onDuty', 'free', ...driverAway.enumValues])
      .describe('onDuty: has a vehicle now. free: has none.'),
    assignment: z.object({ vehicle: vehicleSchema, shift: shiftSchema }).nullable(),
  })
  .meta({ id: 'Driver' }) satisfies z.ZodType<Driver>;

export const driverListSchema = pageSchema(driverSchema)
  .extend({
    counts: z
      .object({
        all: z.int(),
        onDuty: z.int(),
        free: z.int(),
        onLeave: z.int(),
        absent: z.int(),
        licenseExpiring: z.int(),
      })
      .describe('How many drivers match q and depotId, whatever show says.'),
  })
  .meta({ id: 'DriverList' }) satisfies z.ZodType<DriverList>;

export const driverVehiclesSchema = pageSchema(
  z.object({
    vehicle: vehicleSchema,
    shift: shiftSchema,
    from: time,
    until: time.nullable().describe('Null while the driver has the vehicle.'),
  }),
).meta({ id: 'DriverVehicleList' }) satisfies z.ZodType<Page<DriverVehicle>>;

export const driverQuerySchema = z.object({
  ...pageQuery,
  q: searchText.optional().describe("Part of the name, the phone number or the vehicle's name."),
  depotId: depotIdsQuery,
  show: z
    .enum(['onDuty', 'free', 'onLeave', 'absent', 'licenseExpiring'])
    .optional()
    .describe('licenseExpiring: within 30 days, or expired already.'),
});
export type DriverQuery = z.infer<typeof driverQuerySchema>;

const details = {
  name: z.string().trim().min(1).max(100),
  phoneNumber: phoneNumberSchema,
  emergencyContact: phoneNumberSchema.nullable().optional(),
  depotId: z.uuid(),
  licenseType: z.enum(licenseType.enumValues),
  licenseNumber: z.string().trim().min(1).max(50),
  licenseExpiresOn: z.iso.date(),
  dayVehicleId: z
    .uuid()
    .nullable()
    .optional()
    .describe('The vehicle on the day shift, from now on. Null takes the driver off it.'),
};
export const newDriverSchema = z.object(details).meta({ id: 'NewDriver' });
export type NewDriver = z.infer<typeof newDriverSchema>;

export const driverChangesSchema = newDriverSchema
  .partial()
  .extend({
    away: z
      .enum(driverAway.enumValues)
      .nullable()
      .optional()
      .describe('Lasts until it is changed. Takes the driver off their vehicle. Null: available.'),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'DriverChanges' });
export type DriverChanges = z.infer<typeof driverChangesSchema>;
