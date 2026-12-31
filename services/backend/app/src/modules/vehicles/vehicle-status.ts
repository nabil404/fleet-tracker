import type { VehicleStatus } from '@tracker/types/vehicles';
import { sql, type AnyColumn } from 'drizzle-orm';
import { telemetry, trackers, vehicleMaintenance, vehicles } from '@/db/schema';
import { trackerStatus } from '../trackers/tracker-status';

export const VEHICLE_STATUSES = [
  'inMaintenance',
  'notConnected',
  'offline',
  'active',
  'idle',
  'parked',
] as const satisfies VehicleStatus[];

/** Agrees with the live map, which shows whole km/h. */
export const isMoving = (speedKmh: AnyColumn) => sql`${speedKmh} >= 0.5`;

/**
 * Worked out in the query, so that filters and counts use the same rule as the rows. Needs
 * the open maintenance, the tracker and the newest position joined. An old position does not
 * make a vehicle active: its tracker can report without a GPS fix.
 */
export const vehicleStatus = sql<VehicleStatus>`case
  when ${vehicleMaintenance.id} is not null then 'inMaintenance'
  when ${trackers.lastSignalAt} is null then 'notConnected'
  when ${trackerStatus} in ('offline', 'faulty') then 'offline'
  when ${isMoving(telemetry.speedKmh)} and ${telemetry.recordedAt} > now() - interval '15 minutes'
    then 'active'
  when ${telemetry.ignition} then 'idle'
  when ${telemetry.ignition} is null and exists (
    select from telemetry moved
    where moved.vehicle_id = ${vehicles.id}
      and moved.recorded_at > now() - interval '30 minutes'
      and moved.speed_kmh >= 0.5
  ) then 'idle'
  else 'parked' end`;
