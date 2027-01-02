import { sql } from 'drizzle-orm';
import { files, vehicleMaintenance, vehiclePapers, vehicles } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store';
import {
  COMPANY,
  COMPANY_B,
  executeAs,
  resetDb,
  seedDriver,
  seedTrip,
  seedVehicle,
  testDb,
} from '@test/utils/database';
import { trackerTelemetry } from '@test/utils/payload';

const TABLES = [
  'depots',
  'drivers',
  'files',
  'telemetry',
  'tracker_assignments',
  'trackers',
  'trip_stops',
  'trips',
  'vehicle_latest_positions',
  'vehicle_maintenance',
  'vehicle_papers',
  'vehicles',
];
const db = testDb();
let vehicleOfB: string;
let driverOfB: string;

beforeEach(async () => {
  await resetDb(db);
  const seeded = await seedVehicle(db, { uniqueId: 'phone-B', companyId: COMPANY_B });
  vehicleOfB = seeded.vehicleId;
  await new TelemetryStore(db).save(trackerTelemetry({}, 'phone-B'));
  driverOfB = (await seedDriver(db, { companyId: COMPANY_B })).driverId;
  await withCompany(db, COMPANY_B, async (tx) => {
    const own = { companyId: COMPANY_B, vehicleId: vehicleOfB };
    const startsAt = new Date();
    const [file] = await tx
      .insert(files)
      .values({ companyId: COMPANY_B, contentType: 'image/webp', sizeBytes: 1 })
      .returning();
    await tx.insert(vehiclePapers).values({ ...own, kind: 'fitness', fileId: file.id });
    await tx
      .insert(vehicleMaintenance)
      .values({ ...own, reason: 'Brakes', expectedBackOn: '2027-01-05', startedAt: startsAt });
  });
  await seedTrip(db, {
    companyId: COMPANY_B,
    vehicleId: vehicleOfB,
    driverId: driverOfB,
    places: ['North Depot'],
  });
});
afterAll(() => db.$client.end());

it('protects every table that has a company', async () => {
  const { rows } = await db.execute<{ name: string; protected: boolean }>(sql`
    select c.relname as name,
      c.relrowsecurity and c.relforcerowsecurity
        and exists (select from pg_policy p where p.polrelid = c.oid) as protected
    from pg_class c join pg_attribute a on a.attrelid = c.oid
    where a.attname = 'company_id' and c.relkind in ('r', 'p')
      and c.relnamespace = 'public'::regnamespace
    order by c.relname`);
  expect(rows).toEqual(TABLES.map((name) => ({ name, protected: true })));
});

it.each(TABLES)('shows rows of %s only to their own company', async (table) => {
  const count = sql`select count(*)::int as count from ${sql.identifier(table)}`;
  expect((await executeAs(db, COMPANY_B, count)).rows).toEqual([{ count: 1 }]);
  expect((await executeAs(db, COMPANY, count)).rows).toEqual([{ count: 0 }]);
  expect((await db.execute(count)).rows).toEqual([{ count: 0 }]);
});

it.each(TABLES)('does not let another company change or delete rows of %s', async (table) => {
  const name = sql.identifier(table);
  const updated = await executeAs(db, COMPANY, sql`update ${name} set company_id = ${COMPANY}`);
  expect(updated.rowCount).toBe(0);
  const deleted = await executeAs(db, COMPANY, sql`delete from ${name}`);
  expect(deleted.rowCount).toBe(0);
});

it('refuses to add a row for another company or give one away', async () => {
  const refused = { cause: { code: '42501' } };
  await expect(
    withCompany(db, COMPANY, (tx) =>
      tx.insert(vehicles).values({ companyId: COMPANY_B, name: 'Planted' }),
    ),
  ).rejects.toMatchObject(refused);
  await expect(
    executeAs(db, COMPANY_B, sql`update vehicles set company_id = ${COMPANY}`),
  ).rejects.toMatchObject(refused);
});

it("refuses to link another company's vehicle", async () => {
  const { trackerId } = await seedVehicle(db, { uniqueId: 'phone-1', endsAt: new Date() });
  const link = sql`insert into tracker_assignments (company_id, tracker_id, vehicle_id, starts_at)
    values (${COMPANY}, ${trackerId}, ${vehicleOfB}, '2030-01-01')`;
  await expect(executeAs(db, COMPANY, link)).rejects.toMatchObject({ cause: { code: '23503' } });
});

it("refuses another company's driver or vehicle on a trip, and as the usual driver", async () => {
  const { vehicleId } = await seedVehicle(db, { uniqueId: 'phone-1' });
  const refused = { cause: { code: '23503' } };
  await expect(seedTrip(db, { vehicleId, driverId: driverOfB })).rejects.toMatchObject(refused);
  await expect(seedTrip(db, { vehicleId: vehicleOfB })).rejects.toMatchObject(refused);
  await expect(
    executeAs(db, COMPANY, sql`update vehicles set usual_driver_id = ${driverOfB}`),
  ).rejects.toMatchObject(refused);
});

it('does not leave the company set for the next query', async () => {
  await withCompany(db, COMPANY_B, (tx) => tx.select().from(vehicles));
  const { rows } = await db.execute(sql`select app_current_company() as company`);
  expect(rows).toEqual([{ company: null }]);
});
