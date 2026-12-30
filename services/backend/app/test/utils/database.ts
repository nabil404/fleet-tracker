import { createDatabase, type Database } from '@/db/database.js';
import {
  telemetry,
  trackerAssignments,
  trackers,
  vehicleLatestPositions,
  vehicles,
} from '@/db/schema.js';

export function testDb(): Database {
  return createDatabase(process.env.TEST_DATABASE_URL!);
}

export async function resetDb(db: Database): Promise<void> {
  for (const table of [vehicleLatestPositions, telemetry, trackerAssignments, trackers, vehicles]) {
    await db.delete(table);
  }
}

export async function seedVehicle(
  db: Database,
  options: { uniqueId: string; companyId?: string; startsAt?: Date; endsAt?: Date },
): Promise<{ vehicleId: string; trackerId: string }> {
  const companyId = options.companyId ?? 'test-company';
  const [vehicle] = await db
    .insert(vehicles)
    .values({ companyId, name: `Vehicle of ${options.uniqueId}` })
    .returning();
  const [tracker] = await db
    .insert(trackers)
    .values({ companyId, uniqueId: options.uniqueId, name: options.uniqueId, kind: 'phone' })
    .returning();
  await db.insert(trackerAssignments).values({
    companyId,
    vehicleId: vehicle.id,
    trackerId: tracker.id,
    startsAt: options.startsAt ?? new Date('2026-12-01T00:00:00Z'),
    endsAt: options.endsAt,
  });
  return { vehicleId: vehicle.id, trackerId: tracker.id };
}
