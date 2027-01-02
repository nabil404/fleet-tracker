import { randomInt } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { createDatabase, type Database } from '@/db/database';
import {
  depots,
  drivers,
  organization,
  telemetry,
  trackerAssignments,
  trackers,
  trips,
  tripStops,
  vehicles,
} from '@/db/schema';
import { withCompany } from '@/db/with-company';

export const COMPANY = 'aaaaaaaa-0000-4000-8000-000000000000';
export const COMPANY_B = 'bbbbbbbb-0000-4000-8000-000000000000';

export function testDb(): Database {
  return createDatabase(process.env.TEST_DATABASE_URL!);
}

/** Empties every table and adds the two companies. */
export async function resetDb(db: Database): Promise<void> {
  // Truncating needs the owner. The app's own login only sees one company's rows.
  const owner = createDatabase(process.env.TEST_MIGRATION_DATABASE_URL!);
  try {
    const { rows } = await owner.execute<{ name: string }>(sql`select current_database() as name`);
    if (!rows[0].name.endsWith('_test')) throw new Error(`Refusing to empty ${rows[0].name}`);
    await owner.execute(sql`truncate organization, "user", verification, sign_in_attempts cascade`);
  } finally {
    await owner.$client.end();
  }
  await addCompany(db, COMPANY);
  await addCompany(db, COMPANY_B);
}

export async function addCompany(db: Database, id: string): Promise<void> {
  await db
    .insert(organization)
    .values({ id, name: `Name of ${id}`, slug: id, createdAt: new Date() });
}

export async function countReports(db: Database): Promise<number> {
  let count = 0;
  for (const { id } of await db.select({ id: organization.id }).from(organization)) {
    count += await withCompany(db, id, (tx) => tx.$count(telemetry));
  }
  return count;
}

/** Runs one statement as a company. */
export const executeAs = (db: Database, companyId: string, query: SQL) =>
  withCompany(db, companyId, (tx) => tx.execute(query));

export async function seedVehicle(
  db: Database,
  options: { uniqueId: string; companyId?: string; startsAt?: Date; endsAt?: Date },
): Promise<{ vehicleId: string; trackerId: string }> {
  const companyId = options.companyId ?? COMPANY;
  return withCompany(db, companyId, async (tx) => {
    const [vehicle] = await tx
      .insert(vehicles)
      .values({ companyId, name: `Vehicle of ${options.uniqueId}` })
      .returning();
    const [tracker] = await tx
      .insert(trackers)
      .values({ companyId, uniqueId: options.uniqueId, kind: 'phone' })
      .returning();
    await tx.insert(trackerAssignments).values({
      companyId,
      vehicleId: vehicle.id,
      trackerId: tracker.id,
      startsAt: options.startsAt ?? new Date('2026-12-01T00:00:00Z'),
      endsAt: options.endsAt,
    });
    return { vehicleId: vehicle.id, trackerId: tracker.id };
  });
}

/** Adds a tracker that is on no vehicle. */
export const seedTracker = (
  db: Database,
  { uniqueId, companyId = COMPANY }: { uniqueId: string; companyId?: string },
): Promise<string> =>
  withCompany(db, companyId, async (tx) => {
    const [{ id }] = await tx
      .insert(trackers)
      .values({ companyId, uniqueId, kind: 'phone' })
      .returning();
    return id;
  });

/** Adds a driver, and a depot named after them. */
export const seedDriver = (
  db: Database,
  { name = 'Karim Uddin', companyId = COMPANY }: { name?: string; companyId?: string } = {},
): Promise<{ driverId: string; depotId: string }> =>
  withCompany(db, companyId, async (tx) => {
    const [depot] = await tx
      .insert(depots)
      .values({
        companyId,
        name: `Depot of ${name}`,
        address: '12 Dock Road, Dhaka',
        location: { x: 90.4301, y: 23.7512 },
      })
      .returning();
    const [driver] = await tx
      .insert(drivers)
      .values({
        companyId,
        name,
        phoneNumber: String(randomInt(1_000_000, 10_000_000)),
        depotId: depot.id,
        licenseType: 'heavy',
        licenseNumber: 'DL-1',
        licenseExpiresOn: '2030-01-01',
      })
      .returning();
    return { driverId: driver.id, depotId: depot.id };
  });

/** Adds a trip, because nothing in the API makes one yet. It leaves now unless told otherwise. */
export const seedTrip = (
  db: Database,
  {
    companyId = COMPANY,
    vehicleId,
    driverId = null,
    departsAt = new Date(),
    stage = 'scheduled',
    places = ['North Depot', 'Port Depot'],
  }: {
    companyId?: string;
    vehicleId: string;
    driverId?: string | null;
    departsAt?: Date;
    stage?: 'scheduled' | 'onTheRoad' | 'ended';
    places?: string[];
  },
): Promise<string> =>
  withCompany(db, companyId, async (tx) => {
    const [{ id }] = await tx
      .insert(trips)
      .values({
        companyId,
        vehicleId,
        driverId,
        startedAt: stage === 'scheduled' ? null : departsAt,
        endedAt: stage === 'ended' ? new Date(departsAt.getTime() + 3_600_000) : null,
      })
      .returning({ id: trips.id });
    await tx.insert(tripStops).values(
      places.map((place, position) => ({
        companyId,
        tripId: id,
        position,
        place,
        dueAt: new Date(departsAt.getTime() + position * 3_600_000),
      })),
    );
    return id;
  });

/** Gives a tracker to a new vehicle in another company, from a moment on. */
export async function moveTracker(
  db: Database,
  move: { trackerId: string; from: string; to: string; at: Date },
): Promise<{ vehicleId: string }> {
  await executeAs(
    db,
    move.from,
    sql`update tracker_assignments set ends_at = ${move.at.toISOString()} where tracker_id = ${move.trackerId}`,
  );
  return withCompany(db, move.to, async (tx) => {
    const [vehicle] = await tx
      .insert(vehicles)
      .values({ companyId: move.to, name: 'New vehicle' })
      .returning();
    await tx.insert(trackerAssignments).values({
      companyId: move.to,
      trackerId: move.trackerId,
      vehicleId: vehicle.id,
      startsAt: move.at,
    });
    return { vehicleId: vehicle.id };
  });
}
