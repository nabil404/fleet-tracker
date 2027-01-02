import { and, eq, gte, isNotNull, lte, sql, type SQL } from 'drizzle-orm';
import { telemetry } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import { isMoving } from './vehicle-status';

/**
 * How far the vehicle drove from one moment until another, or until now. Null when no position
 * is known. A parked phone drifts by some metres, so a step counts only when the vehicle moved.
 */
export async function distanceKm(
  tx: Transaction,
  vehicle: { companyId: string; id: string },
  from: Date | SQL,
  until: Date | null = null,
): Promise<number | null> {
  const byTime = sql`(order by ${telemetry.recordedAt})`;
  const steps = tx
    .select({
      metres: sql<number>`ST_Distance(${telemetry.location}::geography,
        lag(${telemetry.location}) over ${byTime}::geography)`.as('metres'),
      moving: sql<boolean>`${isMoving(telemetry.speedKmh)}
        or lag(${isMoving(telemetry.speedKmh)}) over ${byTime}`.as('moving'),
    })
    .from(telemetry)
    .where(
      and(
        eq(telemetry.companyId, vehicle.companyId),
        eq(telemetry.vehicleId, vehicle.id),
        isNotNull(telemetry.location),
        gte(telemetry.recordedAt, from),
        until ? lte(telemetry.recordedAt, until) : undefined,
      ),
    )
    .as('steps');
  const [{ metres }] = await tx
    .select({
      metres: sql<number | null>`case when count(*) > 0
        then coalesce(sum(${steps.metres}) filter (where ${steps.moving}), 0) end`,
    })
    .from(steps);
  return metres === null ? null : Math.round(metres / 100) / 10;
}
