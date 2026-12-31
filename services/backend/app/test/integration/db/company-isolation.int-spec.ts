import { sql } from 'drizzle-orm';
import { vehicles } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store';
import { COMPANY, COMPANY_B, executeAs, resetDb, seedVehicle, testDb } from '@test/utils/database';
import { trackerTelemetry } from '@test/utils/payload';

const TABLES = [
  'telemetry',
  'tracker_assignments',
  'trackers',
  'vehicle_latest_positions',
  'vehicles',
];
const db = testDb();
let vehicleOfB: string;

beforeEach(async () => {
  await resetDb(db);
  const seeded = await seedVehicle(db, { uniqueId: 'phone-B', companyId: COMPANY_B });
  vehicleOfB = seeded.vehicleId;
  await new TelemetryStore(db).save(trackerTelemetry({}, 'phone-B'));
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

it('does not leave the company set for the next query', async () => {
  await withCompany(db, COMPANY_B, (tx) => tx.select().from(vehicles));
  const { rows } = await db.execute(sql`select app_current_company() as company`);
  expect(rows).toEqual([{ company: null }]);
});
