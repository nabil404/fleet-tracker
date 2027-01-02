import type { Driver, DriverList, DriverTrip, DriverVehicle } from '@tracker/types/drivers';
import type { Page } from '@tracker/types/pagination';
import { z } from 'zod';
import { pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';
import { phoneNumberSchema } from '@/common/phone-number';
import { driverAway, licenseType } from '@/db/schema';
import { depotIdsQuery, depotSchema } from '../depots/depot.schema';
import {
  drivenTripSchema,
  listedTripSchema,
  openTripsSchema,
  tripSchema,
} from '../trips/trip.schema';
import { vehicleSchema } from '../vehicles/vehicle.schema';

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
      .enum(['onTheRoad', 'free', ...driverAway.enumValues])
      .describe('onTheRoad: drives a trip now. free: does not.'),
    usualVehicle: vehicleSchema
      .nullable()
      .describe('The first by name, when they are the usual driver of several.'),
    trip: tripSchema
      .extend({ vehicle: vehicleSchema })
      .nullable()
      .describe('The one on the road now, or else the next one.'),
    openTrips: openTripsSchema,
    nextTripToday: z.iso
      .datetime()
      .nullable()
      .describe('When the next trip leaves, if that is today where the company works.'),
  })
  .meta({ id: 'Driver' }) satisfies z.ZodType<Driver>;

export const driverListSchema = pageSchema(driverSchema)
  .extend({
    counts: z
      .object({
        all: z.int(),
        onTheRoad: z.int(),
        free: z.int(),
        onLeave: z.int(),
        absent: z.int(),
        licenseExpiring: z.int(),
      })
      .describe('How many drivers match q and depotId, whatever show says.'),
  })
  .meta({ id: 'DriverList' }) satisfies z.ZodType<DriverList>;

export const driverTripsSchema = pageSchema(
  listedTripSchema.extend({ vehicle: vehicleSchema }),
).meta({ id: 'DriverTripList' }) satisfies z.ZodType<Page<DriverTrip>>;

export const driverVehiclesSchema = pageSchema(
  drivenTripSchema.extend({ vehicle: vehicleSchema }),
).meta({ id: 'DriverVehicleList' }) satisfies z.ZodType<Page<DriverVehicle>>;

export const driverQuerySchema = z.object({
  ...pageQuery,
  q: searchText
    .optional()
    .describe('Part of the name, the phone number, or the name of a vehicle on their open trips.'),
  depotId: depotIdsQuery,
  show: z
    .enum(['onTheRoad', 'free', 'onLeave', 'absent', 'licenseExpiring'])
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
  usualVehicleId: z
    .uuid()
    .nullable()
    .optional()
    .describe('The only vehicle they are the usual driver of, from now on. Null leaves none.'),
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
      .describe('Lasts until it is changed. Their trips keep them. Null: available.'),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'DriverChanges' });
export type DriverChanges = z.infer<typeof driverChangesSchema>;
