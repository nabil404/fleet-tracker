import type { Page } from '@tracker/types/pagination';
import type { DrivenTrip, ListedTrip, Trip } from '@tracker/types/trips';
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { offsetOf, type PageRequest } from '@/common/pagination/pagination';
import { startOfToday } from '@/db/expiry';
import { drivers, trips, tripStops, vehicles } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import { distanceKm } from '../vehicles/distance';

type TripParts = {
  vehicle: typeof vehicles.$inferSelect;
  /** Null when the trip has none, or its driver was removed. */
  driver: typeof drivers.$inferSelect | null;
};
type OpenTrip = TripParts & { trip: Trip; isToday: boolean };

type Driven = {
  trip: DrivenTrip;
  vehicle: typeof vehicles.$inferSelect;
  driver: typeof drivers.$inferSelect;
};

const firstStop = alias(tripStops, 'first_stop');
const lastStop = alias(tripStops, 'last_stop');
const isFirstStop = and(eq(firstStop.tripId, trips.id), eq(firstStop.position, 0));
const isLastStop = and(
  eq(lastStop.tripId, trips.id),
  sql`${lastStop.position} = (
    select max(each.position) from trip_stops each where each.trip_id = ${trips.id})`,
);

/**
 * The trips of these vehicles or drivers that have not ended, by the ID of the vehicle or
 * driver. The one on the road comes first, then the one that leaves next.
 */
export async function openTripsOf(
  tx: Transaction,
  side: 'vehicleId' | 'driverId',
  ids: string[],
  timeZone: string,
): Promise<Map<string, OpenTrip[]>> {
  const found = new Map<string, OpenTrip[]>();
  if (ids.length === 0) return found;
  const today = startOfToday(timeZone);
  const rows = await tx
    .select({
      trip: trips,
      vehicle: vehicles,
      driver: drivers,
      from: firstStop.place,
      departsAt: firstStop.dueAt,
      to: lastStop.place,
      dueAt: lastStop.dueAt,
      isToday: sql<boolean>`${firstStop.dueAt} >= ${today}
        and ${firstStop.dueAt} < ${today} + interval '1 day'`,
    })
    .from(trips)
    .innerJoin(firstStop, isFirstStop)
    .innerJoin(lastStop, isLastStop)
    .innerJoin(vehicles, eq(vehicles.id, trips.vehicleId))
    .leftJoin(drivers, and(eq(drivers.id, trips.driverId), isNull(drivers.removedAt)))
    .where(and(inArray(trips[side], ids), isNull(trips.endedAt)))
    .orderBy(sql`${trips.startedAt} is null`, asc(firstStop.dueAt), asc(trips.id));
  for (const { trip, vehicle, driver, from, to, departsAt, dueAt, isToday } of rows) {
    const id = trip[side]!;
    const open: OpenTrip = {
      trip: {
        id: trip.id,
        stage: trip.startedAt ? 'onTheRoad' : 'scheduled',
        from,
        to,
        departsAt: departsAt.toISOString(),
        dueAt: dueAt.toISOString(),
      },
      isToday,
      vehicle,
      driver,
    };
    found.set(id, [...(found.get(id) ?? []), open]);
  }
  return found;
}

/**
 * Every trip of a vehicle or driver: the planned ones, the next first, then those that have left,
 * the one on the road first and then the latest.
 */
export async function allTripsOf(
  tx: Transaction,
  companyId: string,
  side: 'vehicleId' | 'driverId',
  id: string,
  request: PageRequest,
): Promise<Page<TripParts & { trip: ListedTrip }>> {
  const where = eq(trips[side], id);
  const rows = await tx
    .select({
      trip: trips,
      vehicle: vehicles,
      driver: drivers,
      from: firstStop.place,
      departsAt: firstStop.dueAt,
      to: lastStop.place,
      dueAt: lastStop.dueAt,
    })
    .from(trips)
    .innerJoin(firstStop, isFirstStop)
    .innerJoin(lastStop, isLastStop)
    .innerJoin(vehicles, eq(vehicles.id, trips.vehicleId))
    .leftJoin(drivers, and(eq(drivers.id, trips.driverId), isNull(drivers.removedAt)))
    .where(where)
    .orderBy(
      sql`${trips.startedAt} is not null`,
      sql`case when ${trips.startedAt} is null then ${firstStop.dueAt} end`,
      sql`${trips.endedAt} is not null`,
      desc(trips.startedAt),
      asc(trips.id),
    )
    .limit(request.limit)
    .offset(offsetOf(request));
  const data = [];
  for (const { trip, vehicle, driver, from, to, departsAt, dueAt } of rows) {
    const { startedAt, endedAt } = trip;
    const stage = endedAt ? 'ended' : startedAt ? 'onTheRoad' : 'scheduled';
    data.push({
      trip: {
        id: trip.id,
        stage,
        from,
        to,
        departsAt: departsAt.toISOString(),
        dueAt: dueAt.toISOString(),
        startedAt: startedAt?.toISOString() ?? null,
        endedAt: endedAt?.toISOString() ?? null,
        distanceKm:
          startedAt &&
          (await distanceKm(tx, { companyId, id: trip.vehicleId }, startedAt, endedAt)),
      } satisfies ListedTrip,
      vehicle,
      driver,
    });
  }
  return { data, pagination: { ...request, total: await tx.$count(trips, where) } };
}

/**
 * Who drove what: the trips of a vehicle or driver that have left and had a driver. The one on
 * the road comes first, then the latest. Also those of a vehicle or driver removed since.
 */
export async function drivenTripsOf(
  tx: Transaction,
  side: 'vehicleId' | 'driverId',
  id: string,
  request: PageRequest,
): Promise<Page<Driven>> {
  const where = and(eq(trips[side], id), isNotNull(trips.driverId), isNotNull(trips.startedAt));
  const rows = await tx
    .select({
      trip: trips,
      vehicle: vehicles,
      driver: drivers,
      from: firstStop.place,
      to: lastStop.place,
    })
    .from(trips)
    .innerJoin(firstStop, isFirstStop)
    .innerJoin(lastStop, isLastStop)
    .innerJoin(vehicles, eq(vehicles.id, trips.vehicleId))
    .innerJoin(drivers, eq(drivers.id, trips.driverId))
    .where(where)
    .orderBy(sql`${trips.endedAt} is not null`, desc(trips.startedAt), asc(trips.id))
    .limit(request.limit)
    .offset(offsetOf(request));
  const data = rows.map(({ trip, vehicle, driver, from, to }) => ({
    trip: {
      id: trip.id,
      from,
      to,
      startedAt: trip.startedAt!.toISOString(),
      drivingNow: !trip.endedAt,
    },
    vehicle,
    driver,
  }));
  return { data, pagination: { ...request, total: await tx.$count(trips, where) } };
}

// Written out, because Drizzle leaves the table out of a column when a query has no join, and
// "id" would then be the one of the trip.

/** Whether the driver of the row drives a trip now. */
export const isOnTheRoad = sql<boolean>`exists (
  select from trips where trips.driver_id = drivers.id
    and trips.started_at is not null and trips.ended_at is null)`;

/** Whether the vehicle of the row has an open trip with a driver whose name has the text. */
export const hasTripWithDriver = (text: string) => sql`exists (
  select from trips join drivers on drivers.id = trips.driver_id and drivers.removed_at is null
  where trips.vehicle_id = vehicles.id and trips.ended_at is null
    and strpos(lower(drivers.name), lower(${text})) > 0)`;

/** Whether the driver of the row has an open trip with a vehicle whose name has the text. */
export const hasTripWithVehicle = (text: string) => sql`exists (
  select from trips join vehicles on vehicles.id = trips.vehicle_id
  where trips.driver_id = drivers.id and trips.ended_at is null
    and strpos(lower(vehicles.name), lower(${text})) > 0)`;
