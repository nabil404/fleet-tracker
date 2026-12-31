import { and, eq } from 'drizzle-orm';
import { createDatabase } from './database';
import { organization, trackerAssignments, trackers, vehicles } from './schema';
import { withCompany } from './with-company';

const { DATABASE_URL, DEMO_COMPANY_ID: companyId, PHONE_DEVICE_ID: uniqueId } = process.env;
if (!DATABASE_URL || !companyId || !uniqueId) {
  throw new Error('DATABASE_URL, DEMO_COMPANY_ID and PHONE_DEVICE_ID must be set');
}

const name = 'Demo vehicle 1';
const db = createDatabase(DATABASE_URL);
try {
  await db
    .insert(organization)
    .values({ id: companyId, name: 'Demo Company', slug: companyId, createdAt: new Date() })
    .onConflictDoNothing();
  await withCompany(db, companyId, async (tx) => {
    await tx
      .insert(trackers)
      .values({ companyId, uniqueId, name: 'My phone', kind: 'phone' })
      .onConflictDoNothing({ target: trackers.uniqueId });
    const [tracker] = await tx.select().from(trackers).where(eq(trackers.uniqueId, uniqueId));

    const demoVehicle = and(eq(vehicles.companyId, companyId), eq(vehicles.name, name));
    let [vehicle] = await tx.select().from(vehicles).where(demoVehicle);
    vehicle ??= (await tx.insert(vehicles).values({ companyId, name }).returning())[0];

    const assigned = await tx.$count(
      trackerAssignments,
      eq(trackerAssignments.trackerId, tracker.id),
    );
    if (assigned === 0) {
      await tx.insert(trackerAssignments).values({
        companyId,
        trackerId: tracker.id,
        vehicleId: vehicle.id,
        startsAt: new Date('2026-12-01T00:00:00Z'),
      });
    }
  });
  console.log(`${name} is ready.`);
} finally {
  await db.$client.end();
}
