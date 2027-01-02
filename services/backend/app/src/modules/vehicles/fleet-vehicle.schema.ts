import type { Page } from '@tracker/types/pagination';
import type {
  DriverOfVehicle,
  FleetVehicle,
  Maintenance,
  Paper,
  VehicleDetails,
  VehicleDriver,
  VehicleList,
  VehicleTrip,
} from '@tracker/types/vehicles';
import { z } from 'zod';
import { flag, pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';
import { paperKind, vehicleType } from '@/db/schema';
import { depotIdsQuery, depotSchema } from '../depots/depot.schema';
import { expiryStatusSchema, photoUrlSchema } from '../drivers/driver.schema';
import {
  drivenTripSchema,
  listedTripSchema,
  openTripsSchema,
  tripSchema,
} from '../trips/trip.schema';
import { VEHICLE_STATUSES } from './vehicle-status';
import { vehicleSchema } from './vehicle.schema';

const time = z.iso.datetime();
export const paperKindSchema = z.enum(paperKind.enumValues);
const typeSchema = z.enum(vehicleType.enumValues);

const paperSchema = z
  .object({
    kind: paperKindSchema,
    expiresOn: z.iso.date().nullable(),
    status: z
      .enum([...expiryStatusSchema.options, 'missing'])
      .describe('expiring: within 30 days. missing: there is no date.'),
    hasFile: z.boolean().describe('Whether there is a scan or photo.'),
  })
  .meta({ id: 'Paper' }) satisfies z.ZodType<Paper>;

const vehicleDriverSchema = z
  .object({ id: z.uuid(), name: z.string(), photoUrl: photoUrlSchema, phoneNumber: z.string() })
  .meta({ id: 'VehicleDriver' }) satisfies z.ZodType<VehicleDriver>;

const fleetVehicleSchema = vehicleSchema
  .extend({
    plate: z.string().nullable(),
    type: typeSchema.nullable(),
    model: z.string().nullable(),
    capacityTonnes: z.number().nullable(),
    depot: depotSchema.nullable(),
    odometerKm: z.int().nullable(),
    nextServiceKm: z.int().nullable(),
    status: z
      .enum(VEHICLE_STATUSES)
      .describe(
        'notConnected: no tracker, or no report yet. offline: the tracker stopped reporting or is faulty. idle: standing with the engine on, or moved in the last 30 minutes when the tracker does not report the engine.',
      ),
    lastPosition: z
      .object({
        at: time,
        latitude: z.number(),
        longitude: z.number(),
        speedKmh: z.number(),
      })
      .nullable(),
    tracker: z
      .object({
        id: z.uuid(),
        lastSignalAt: time.nullable(),
        number: z.string().optional().describe('Works like a key. Left out for a dispatcher.'),
        numberEnd: z.string().describe('The last 4 digits.'),
      })
      .nullable(),
    maintenance: z
      .object({ reason: z.string(), expectedBackOn: z.iso.date(), since: time })
      .nullable()
      .describe('Null when the vehicle is not in the workshop.'),
    usualDriver: vehicleDriverSchema
      .nullable()
      .describe('Who normally drives it. Filled in for a new trip.'),
    trip: tripSchema
      .extend({
        driver: vehicleDriverSchema.nullable().describe('Null while the trip needs a driver.'),
      })
      .nullable()
      .describe('The one on the road now, or else the next one.'),
    openTrips: openTripsSchema,
    papers: z.array(paperSchema).describe('One of each kind.'),
  })
  .meta({ id: 'FleetVehicle' }) satisfies z.ZodType<FleetVehicle>;

export const vehicleDetailsSchema = fleetVehicleSchema
  .extend({
    lastMovedAt: time.nullable(),
    distanceTodayKm: z.number().describe('While moving, from midnight where the company works.'),
  })
  .meta({ id: 'VehicleDetails' }) satisfies z.ZodType<VehicleDetails>;

const TABS = ['available', 'active', 'inMaintenance', 'offline', 'papersExpiring'] as const;

export const vehicleListSchema = pageSchema(fleetVehicleSchema)
  .extend({
    counts: z
      .object({
        all: z.int(),
        available: z.int(),
        active: z.int(),
        inMaintenance: z.int(),
        offline: z.int(),
        papersExpiring: z.int(),
      })
      .describe('How many vehicles match the other parameters, whatever show says.'),
  })
  .meta({ id: 'VehicleList' }) satisfies z.ZodType<VehicleList>;

export const vehicleQuerySchema = z.object({
  ...pageQuery,
  q: searchText
    .optional()
    .describe('Part of the name, the plate, or the name of a driver on its open trips.'),
  hasTracker: flag.optional().describe('Whether a tracker is on the vehicle now.'),
  type: typeSchema.optional(),
  depotId: depotIdsQuery,
  show: z
    .enum(TABS)
    .optional()
    .describe('available: idle or parked. papersExpiring: within 30 days, or expired already.'),
});
export type VehicleQuery = z.infer<typeof vehicleQuerySchema>;

export const nextNameQuerySchema = z.object({ type: typeSchema });
export const nextNameSchema = z.object({ name: z.string() }).meta({ id: 'NextVehicleName' });

const km = z.int().min(0).max(10_000_000);
const details = z.object({
  plate: z.string().trim().min(1).max(30),
  type: typeSchema,
  model: z.string().trim().min(1).max(100),
  capacityTonnes: z.number().positive().max(1000),
  depotId: z.uuid(),
  odometerKm: km.nullable().optional(),
  nextServiceKm: km.nullable().optional().describe('Not less than the odometer.'),
  papers: z
    .partialRecord(paperKindSchema, z.iso.date().nullable())
    .optional()
    .describe('When each paper expires. Null clears the date. A kind left out does not change.'),
  usualDriverId: z
    .uuid()
    .nullable()
    .optional()
    .describe('Can be the usual driver of other vehicles too. Null leaves it without one.'),
  trackerId: z
    .uuid()
    .nullable()
    .optional()
    .describe('A tracker that is on no vehicle and not faulty. Null takes the tracker off.'),
});

export const newVehicleSchema = details
  .extend({
    name: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .describe('The ID on screen, such as TRK-1042. It cannot be changed later.'),
  })
  .meta({ id: 'NewVehicle' });
export type NewVehicle = z.infer<typeof newVehicleSchema>;

export const vehicleChangesSchema = details
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'VehicleChanges' });
export type VehicleChanges = z.infer<typeof vehicleChangesSchema>;

export const newMaintenanceSchema = z
  .object({ reason: z.string().trim().min(1).max(200), expectedBackOn: z.iso.date() })
  .meta({ id: 'NewMaintenance' });
export type NewMaintenance = z.infer<typeof newMaintenanceSchema>;

export const maintenanceListSchema = pageSchema(
  z.object({
    id: z.uuid(),
    reason: z.string(),
    expectedBackOn: z.iso.date(),
    from: time,
    until: time.nullable().describe('Null while the vehicle is in the workshop.'),
  }),
).meta({ id: 'MaintenanceList' }) satisfies z.ZodType<Page<Maintenance>>;

export const vehicleTripsSchema = pageSchema(
  listedTripSchema.extend({ driver: vehicleDriverSchema.nullable() }),
).meta({ id: 'VehicleTripList' }) satisfies z.ZodType<Page<VehicleTrip>>;

export const vehicleDriversSchema = pageSchema(
  drivenTripSchema.extend({ driver: vehicleDriverSchema }),
).meta({ id: 'VehicleDriverList' }) satisfies z.ZodType<Page<DriverOfVehicle>>;
