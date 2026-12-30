import { Inject, Injectable } from '@nestjs/common';
import type { PublicVehicle } from '@tracker/types/realtime';
import { and, eq, gt, gte, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import { DB, type Database } from '@/db/database.js';
import {
  telemetry,
  trackerAssignments,
  trackers,
  vehicleLatestPositions,
  vehicles,
} from '@/db/schema.js';
import type { TrackerTelemetry } from '../sources/dto/tracker-telemetry.dto.js';

/** A vehicle's newest position, with the company allowed to see it. */
export type VehiclePosition = PublicVehicle & { companyId: string };

export type SaveResult =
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

const appliesAt = (time: Date) =>
  and(
    lte(trackerAssignments.startsAt, time),
    or(isNull(trackerAssignments.endsAt), gt(trackerAssignments.endsAt, time)),
  );

@Injectable()
export class TelemetryStore {
  constructor(@Inject(DB) private readonly db: Database) {}

  async save(report: TrackerTelemetry): Promise<SaveResult> {
    return this.db.transaction(async (tx) => {
      const [assignment] = await tx
        .select({
          companyId: trackerAssignments.companyId,
          trackerId: trackerAssignments.trackerId,
          vehicleId: trackerAssignments.vehicleId,
        })
        .from(trackerAssignments)
        .innerJoin(trackers, eq(trackers.id, trackerAssignments.trackerId))
        .where(and(eq(trackers.uniqueId, report.trackerUniqueId), appliesAt(report.recordedAt)));
      if (!assignment) return { outcome: 'unassigned' };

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
                eq(telemetry.trackerId, assignment.trackerId),
                eq(telemetry.recordedAt, report.recordedAt),
                location ? isNotNull(telemetry.location) : isNull(telemetry.location),
              ),
            )
        )[0];
      const outcome = inserted ? 'saved' : 'duplicate';
      if (!hasLocation(row)) return { outcome, latest: null };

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
        .where(eq(vehicleLatestPositions.vehicleId, row.vehicleId));

      const isLatest = current.telemetryId === row.id;
      return { outcome, latest: isLatest ? toVehiclePosition(row, current.vehicleName) : null };
    });
  }

  async latestForCompany(companyId: string): Promise<VehiclePosition[]> {
    const rows = await this.db
      .select({ report: telemetry, vehicleName: vehicles.name })
      .from(vehicleLatestPositions)
      .innerJoin(telemetry, eq(telemetry.id, vehicleLatestPositions.telemetryId))
      .innerJoin(vehicles, eq(vehicles.id, vehicleLatestPositions.vehicleId))
      .where(eq(vehicleLatestPositions.companyId, companyId));
    return rows.flatMap(({ report, vehicleName }) =>
      hasLocation(report) ? [toVehiclePosition(report, vehicleName)] : [],
    );
  }

  /** The device identifiers of trackers that are on a vehicle now. */
  async activeTrackerIds(now: Date): Promise<string[]> {
    const rows = await this.db
      .select({ uniqueId: trackers.uniqueId })
      .from(trackerAssignments)
      .innerJoin(trackers, eq(trackers.id, trackerAssignments.trackerId))
      .where(appliesAt(now));
    return rows.map((row) => row.uniqueId);
  }

  /** Keys of the reports already saved for a tracker, see reportKey. */
  async savedReports(trackerUniqueId: string, from: Date): Promise<Set<string>> {
    const rows = await this.db
      .select({ recordedAt: telemetry.recordedAt, location: telemetry.location })
      .from(telemetry)
      .innerJoin(trackers, eq(trackers.id, telemetry.trackerId))
      .where(and(eq(trackers.uniqueId, trackerUniqueId), gte(telemetry.recordedAt, from)));
    return new Set(rows.map(reportKey));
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
