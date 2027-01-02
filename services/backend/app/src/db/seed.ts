import { and, eq } from 'drizzle-orm';
import { createDatabase } from './database';
import { organization, trackerAssignments, trackers, vehicles } from './schema';
import { withCompany } from './with-company';

const { DATABASE_URL, PHONE_DEVICE_ID: uniqueId } = process.env;
if (!DATABASE_URL || !uniqueId) throw new Error('DATABASE_URL and PHONE_DEVICE_ID must be set');

// The same slug as in README.md, whose next step adds an owner to this company.
const slug = 'demo-company';
const name = 'Demo vehicle 1';
const db = createDatabase(DATABASE_URL);
try {
  await db
    .insert(organization)
    .values({ name: 'Demo Company', slug, createdAt: new Date() })
    .onConflictDoNothing({ target: organization.slug });
  const [{ id: companyId }] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, slug));
  await withCompany(db, companyId, async (tx) => {
    await tx
      .insert(trackers)
      .values({ companyId, uniqueId, kind: 'phone' })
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
