import type { DrivenTrip, ListedTrip, Trip } from '@tracker/types/trips';
import { z } from 'zod';

const time = z.iso.datetime();

/** What a vehicle and a driver show of a trip. */
export const tripSchema = z.object({
  id: z.uuid(),
  stage: z.enum(['onTheRoad', 'scheduled']).describe('scheduled: it has not left yet.'),
  from: z.string().describe('The first stop.'),
  to: z.string().describe('The last stop.'),
  departsAt: time.describe('When it should leave the first stop.'),
  dueAt: time.describe('When it should reach the last stop.'),
}) satisfies z.ZodType<Trip>;

/** What the Trips tab of a vehicle and a driver shows of a trip. */
export const listedTripSchema = tripSchema.extend({
  stage: z.enum(['scheduled', 'onTheRoad', 'ended']),
  startedAt: time.nullable(),
  endedAt: time.nullable(),
  distanceKm: z
    .number()
    .nullable()
    .describe('So far, or in all. Null before it leaves, and when no position is known.'),
}) satisfies z.ZodType<ListedTrip>;

/** What the history of a vehicle and a driver shows of a trip. */
export const drivenTripSchema = tripSchema.pick({ id: true, from: true, to: true }).extend({
  startedAt: time,
  drivingNow: z.boolean().describe('Whether it has not ended.'),
}) satisfies z.ZodType<DrivenTrip>;

export const openTripsSchema = z.int().describe('How many trips have not ended.');
