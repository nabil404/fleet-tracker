import { sql } from 'drizzle-orm';
import { telemetry, trackerAssignments } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { COMPANY, COMPANY_B, executeAs, resetDb, seedVehicle, testDb } from '@test/utils/database';

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$client.end());

const addReport = (values: typeof telemetry.$inferInsert) =>
  withCompany(db, COMPANY, (tx) => tx.insert(telemetry).values(values));

const row = (ids: { vehicleId: string; trackerId: string }) => ({
  ...ids,
  companyId: COMPANY,
  source: 'traccar' as const,
  recordedAt: new Date('2026-12-28T10:00:00Z'),
  location: { x: 90.4125, y: 23.8103 },
  speedKmh: 0,
});

it('refuses two locations from one tracker at the same time', async () => {
  const ids = await seedVehicle(db, { uniqueId: 'phone-1' });
  await addReport(row(ids));
  await expect(addReport(row(ids))).rejects.toMatchObject({
    cause: { code: '23505' },
  });
});

it('refuses a location without a speed', async () => {
  const ids = await seedVehicle(db, { uniqueId: 'phone-1' });
  await expect(addReport({ ...row(ids), speedKmh: null })).rejects.toMatchObject({
    cause: { code: '23514' },
  });
});

it('stores locations as WGS 84 coordinates', async () => {
  await addReport(row(await seedVehicle(db, { uniqueId: 'phone-1' })));
  const result = await executeAs(db, COMPANY, sql`select ST_SRID(location) as srid from telemetry`);
  expect(result.rows).toEqual([{ srid: 4326 }]);
});

it('refuses two assignments of one tracker that overlap', async () => {
  const ids = await seedVehicle(db, { uniqueId: 'phone-1' });
  const { vehicleId } = await seedVehicle(db, { uniqueId: 'phone-B', companyId: COMPANY_B });
  const overlapping = {
    companyId: COMPANY_B,
    trackerId: ids.trackerId,
    vehicleId,
    startsAt: new Date('2026-12-20T00:00:00Z'),
  };
  await expect(
    withCompany(db, COMPANY_B, (tx) => tx.insert(trackerAssignments).values(overlapping)),
  ).rejects.toMatchObject({
    cause: { code: '23P01' },
  });
});

it('refuses two trackers on one vehicle at the same time', async () => {
  const { vehicleId } = await seedVehicle(db, { uniqueId: 'phone-1' });
  const { trackerId } = await seedVehicle(db, {
    uniqueId: 'phone-2',
    endsAt: new Date('2026-12-02'),
  });
  const second = { companyId: COMPANY, trackerId, vehicleId, startsAt: new Date('2026-12-20') };
  await expect(
    withCompany(db, COMPANY, (tx) => tx.insert(trackerAssignments).values(second)),
  ).rejects.toMatchObject({ cause: { code: '23P01' } });
});

it('connects as a user that owns no tables', async () => {
  const owned = await db.execute(
    sql`select 1 from pg_tables where schemaname = 'public' and tableowner = current_user`,
  );
  expect(owned.rows).toHaveLength(0);
});

it('stores every ID as a uuid, except counters and the IDs of other systems', async () => {
  const { rows } = await db.execute<{ name: string }>(sql`
    select table_name || '.' || column_name as name from information_schema.columns
    where table_schema = 'public' and (column_name = 'id' or column_name like '%\\_id')
      and data_type <> 'uuid'
    order by 1`);
  expect(rows.map(({ name }) => name)).toEqual([
    'account.account_id',
    'account.provider_id',
    'password_history.id',
    'telemetry.id',
    'trackers.unique_id',
    'vehicle_latest_positions.telemetry_id',
  ]);
});
