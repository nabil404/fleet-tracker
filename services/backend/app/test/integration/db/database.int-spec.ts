import { sql } from 'drizzle-orm';
import { telemetry, trackerAssignments } from '@/db/schema.js';
import { resetDb, seedVehicle, testDb } from '@test/utils/database.js';

const db = testDb();
beforeEach(() => resetDb(db));
afterAll(() => db.$client.end());

const row = (ids: { vehicleId: string; trackerId: string }) => ({
  ...ids,
  companyId: 'test-company',
  source: 'traccar' as const,
  recordedAt: new Date('2026-12-28T10:00:00Z'),
  location: { x: 90.4125, y: 23.8103 },
  speedKmh: 0,
});

it('refuses two locations from one tracker at the same time', async () => {
  const ids = await seedVehicle(db, { uniqueId: 'phone-1' });
  await db.insert(telemetry).values(row(ids));
  await expect(db.insert(telemetry).values(row(ids))).rejects.toMatchObject({
    cause: { code: '23505' },
  });
});

it('refuses a location without a speed', async () => {
  const ids = await seedVehicle(db, { uniqueId: 'phone-1' });
  await expect(db.insert(telemetry).values({ ...row(ids), speedKmh: null })).rejects.toMatchObject({
    cause: { code: '23514' },
  });
});

it('stores locations as WGS 84 coordinates', async () => {
  await db.insert(telemetry).values(row(await seedVehicle(db, { uniqueId: 'phone-1' })));
  const result = await db.execute(sql`select ST_SRID(location) as srid from telemetry`);
  expect(result.rows).toEqual([{ srid: 4326 }]);
});

it('refuses two assignments of one tracker that overlap', async () => {
  const ids = await seedVehicle(db, { uniqueId: 'phone-1' });
  const overlapping = {
    ...ids,
    companyId: 'other-company',
    startsAt: new Date('2026-12-20T00:00:00Z'),
  };
  await expect(db.insert(trackerAssignments).values(overlapping)).rejects.toMatchObject({
    cause: { code: '23P01' },
  });
});

it('connects as a user that owns no tables', async () => {
  const owned = await db.execute(
    sql`select 1 from pg_tables where schemaname = 'public' and tableowner = current_user`,
  );
  expect(owned.rows).toHaveLength(0);
});
