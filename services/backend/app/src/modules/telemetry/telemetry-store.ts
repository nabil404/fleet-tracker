import { Inject, Injectable } from '@nestjs/common';
import type { PublicVehicle } from '@tracker/types/realtime';
import { and, eq, gte, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { DB, type Database } from '@/db/database';
import { telemetry, trackers, vehicleLatestPositions, vehicles } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import type { TrackerTelemetry } from '../sources/dto/tracker-telemetry.dto';

/** A vehicle's newest position, with the company allowed to see it. */
export type VehiclePosition = PublicVehicle & { companyId: string };

export type SaveResult =
  /** No tracker in use has this identifier. */
  | { outcome: 'unregistered' }
  /** The tracker was on no vehicle at the time. Only its last signal is kept. */
  | { outcome: 'unassigned' }
  | {
      outcome: 'saved' | 'duplicate';
      /** Set when this is the vehicle's newest position, even if it was saved before. */
      latest: VehiclePosition | null;
    };

type TelemetryRow = typeof telemetry.$inferSelect;
type LocatedRow = TelemetryRow & {
  location: NonNullable<TelemetryRow['location']>;
  speedKmh: number;
};

@Injectable()
export class TelemetryStore {
  constructor(@Inject(DB) private readonly db: Database) {}

  async save(report: TrackerTelemetry): Promise<SaveResult> {
    const registered = await this.recordSignal(report);
    const assignment = await this.assignmentAt(report.trackerUniqueId, report.recordedAt);
    if (!assignment) return { outcome: registered ? 'unassigned' : 'unregistered' };

    return withCompany(this.db, assignment.companyId, async (tx) => {
      const { location } = report;
      const [inserted] = await tx
        .insert(telemetry)
        .values({
          ...assignment,
          source: report.source,
          recordedAt: report.recordedAt,
          location: location && { x: location.longitude, y: location.latitude },
          speedKmh: location?.speedKmh,
          course: location?.course,
          altitudeM: location?.altitudeM,
          accuracyM: location?.accuracyM,
          ignition: report.ignition,
          batteryPercent: report.batteryPercent,
        })
        .onConflictDoNothing()
        .returning();
      const row =
        inserted ??
        (
          await tx
            .select()
            .from(telemetry)
            .where(
              and(
                eq(telemetry.companyId, assignment.companyId),
                eq(telemetry.trackerId, assignment.trackerId),
                eq(telemetry.recordedAt, report.recordedAt),
                location ? isNotNull(telemetry.location) : isNull(telemetry.location),
              ),
            )
        ).at(0);
      const outcome = inserted ? 'saved' : 'duplicate';
      // No row means another company saved it, before the assignment dates were changed.
      if (!row || !hasLocation(row)) return { outcome, latest: null };

      await tx
        .insert(vehicleLatestPositions)
        .values({
          vehicleId: row.vehicleId,
          companyId: row.companyId,
          telemetryId: row.id,
          fixTime: row.recordedAt,
        })
        .onConflictDoUpdate({
          target: vehicleLatestPositions.vehicleId,
          set: { telemetryId: row.id, fixTime: row.recordedAt, companyId: row.companyId },
          setWhere: sql`excluded.fix_time > ${vehicleLatestPositions.fixTime}`,
        });

      const [current] = await tx
        .select({ telemetryId: vehicleLatestPositions.telemetryId, vehicleName: vehicles.name })
        .from(vehicleLatestPositions)
        .innerJoin(vehicles, eq(vehicles.id, vehicleLatestPositions.vehicleId))
        .where(
          and(eq(vehicleLatestPositions.vehicleId, row.vehicleId), isNull(vehicles.removedAt)),
        );

      // A late report can be for a vehicle that was removed. It must not return to the map.
      const isLatest = current?.telemetryId === row.id;
      return { outcome, latest: isLatest ? toVehiclePosition(row, current.vehicleName) : null };
    });
  }

  async latestForCompany(companyId: string): Promise<VehiclePosition[]> {
    const rows = await withCompany(this.db, companyId, (tx) =>
      tx
        .select({ report: telemetry, vehicleName: vehicles.name })
        .from(vehicleLatestPositions)
        .innerJoin(telemetry, eq(telemetry.id, vehicleLatestPositions.telemetryId))
        .innerJoin(vehicles, eq(vehicles.id, vehicleLatestPositions.vehicleId))
        .where(and(eq(vehicleLatestPositions.companyId, companyId), isNull(vehicles.removedAt))),
    );
    return rows.flatMap(({ report, vehicleName }) =>
      hasLocation(report) ? [toVehiclePosition(report, vehicleName)] : [],
    );
  }

  /** The device identifiers of trackers that are on a vehicle now, in any company. */
  async activeTrackerIds(now: Date): Promise<string[]> {
    const { rows } = await this.db.execute<{ uniqueId: string }>(
      sql`select id as "uniqueId" from app_active_tracker_ids(${now.toISOString()}) as id`,
    );
    return rows.map((row) => row.uniqueId);
  }

  /**
   * Keys of the reports already saved for a tracker, see reportKey. Includes companies the
   * tracker has left, or catch-up would queue their reports again on every run.
   */
  async savedReports(trackerUniqueId: string, from: Date): Promise<Set<string>> {
    const { rows: companies } = await this.db.execute<{ companyId: string; trackerId: string }>(
      sql`select company_id as "companyId", tracker_id as "trackerId"
          from app_tracker_companies(${trackerUniqueId})`,
    );
    const keys = new Set<string>();
    for (const { companyId, trackerId } of companies) {
      const rows = await withCompany(this.db, companyId, (tx) =>
        tx
          .select({ recordedAt: telemetry.recordedAt, location: telemetry.location })
          .from(telemetry)
          .where(
            and(
              eq(telemetry.companyId, companyId),
              eq(telemetry.trackerId, trackerId),
              gte(telemetry.recordedAt, from),
            ),
          ),
      );
      for (const row of rows) keys.add(reportKey(row));
    }
    return keys;
  }

  /** Keeps a tracker's newest report, even on no vehicle. False when it is not registered. */
  private async recordSignal(report: TrackerTelemetry): Promise<boolean> {
    const { trackerUniqueId, recordedAt, location, batteryPercent } = report;
    const { rows } = await this.db.execute<{ companyId: string; trackerId: string }>(
      sql`select company_id as "companyId", tracker_id as "trackerId"
          from app_registered_tracker(${trackerUniqueId})`,
    );
    const tracker = rows.at(0);
    if (!tracker) return false;
    await withCompany(this.db, tracker.companyId, (tx) =>
      tx
        .update(trackers)
        .set({
          lastSignalAt: recordedAt,
          lastLocation: location && { x: location.longitude, y: location.latitude },
          lastBatteryPercent: batteryPercent,
        })
        .where(
          and(
            eq(trackers.companyId, tracker.companyId),
            eq(trackers.id, tracker.trackerId),
            // The number can be renewed meanwhile. The new one has not been heard from.
            eq(trackers.uniqueId, trackerUniqueId),
            or(isNull(trackers.lastSignalAt), lt(trackers.lastSignalAt, recordedAt)),
          ),
        ),
    );
    return true;
  }

  private async assignmentAt(trackerUniqueId: string, time: Date) {
    const { rows } = await this.db.execute<{
      companyId: string;
      trackerId: string;
      vehicleId: string;
    }>(
      sql`select company_id as "companyId", tracker_id as "trackerId", vehicle_id as "vehicleId"
          from app_tracker_assignment(${trackerUniqueId}, ${time.toISOString()})`,
    );
    return rows.at(0);
  }
}

/** Tells one tracker's reports apart, by the same rule as the unique index. */
export function reportKey(report: { recordedAt: Date; location: object | null }): string {
  return `${report.recordedAt.getTime()}:${report.location ? 'location' : 'no-location'}`;
}

function hasLocation(row: TelemetryRow): row is LocatedRow {
  return row.location !== null && row.speedKmh !== null;
}

function toVehiclePosition(row: LocatedRow, vehicleName: string): VehiclePosition {
  return {
    companyId: row.companyId,
    vehicleId: row.vehicleId,
    vehicleName,
    fixTime: row.recordedAt.toISOString(),
    latitude: row.location.y,
    longitude: row.location.x,
    speedKmh: row.speedKmh,
    course: row.course,
    ignition: row.ignition,
  };
}
