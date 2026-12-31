import { sql, type SQL } from 'drizzle-orm';
import { telemetry, trackers } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { TelemetryStore, reportKey } from '@/modules/telemetry/telemetry-store';
import type { TrackerTelemetry } from '@/modules/sources/dto/tracker-telemetry.dto';
import {
  COMPANY,
  COMPANY_B,
  countReports as countAllReports,
  executeAs,
  moveTracker,
  resetDb,
  seedTracker,
  seedVehicle,
  testDb,
} from '@test/utils/database';

const db = testDb();
const store = new TelemetryStore(db);
beforeEach(() => resetDb(db));
afterAll(() => db.$client.end());

const time = (clock: string) => new Date(`2026-12-28T${clock}Z`);
const at = (clock: string, trackerUniqueId = 'phone-1'): TrackerTelemetry => ({
  source: 'traccar',
  trackerUniqueId,
  recordedAt: time(clock),
  location: {
    latitude: 23.8103,
    longitude: 90.4125,
    speedKmh: 18.52,
    course: 90,
    altitudeM: 8,
    accuracyM: 5,
  },
  ignition: null,
  batteryPercent: 70,
});
const withoutFix = (clock: string): TrackerTelemetry => ({
  ...at(clock),
  location: null,
  ignition: false,
});
const countReports = () => countAllReports(db);
const reportsOf = (companyId: string) =>
  withCompany(db, companyId, (tx) => tx.select().from(telemetry).orderBy(telemetry.recordedAt));

describe('save', () => {
  it('saves the same position once', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    expect((await store.save(at('10:00:00'))).outcome).toBe('saved');
    expect((await store.save(at('10:00:00'))).outcome).toBe('duplicate');
    expect(await countReports()).toBe(1);
  });

  it('describes the vehicle for the live map', async () => {
    const { vehicleId } = await seedVehicle(db, { uniqueId: 'phone-1' });
    expect(await store.save(at('10:00:00'))).toMatchObject({
      latest: {
        companyId: 'test-company',
        vehicleId,
        vehicleName: 'Vehicle of phone-1',
        fixTime: '2026-12-28T10:00:00.000Z',
        latitude: 23.8103,
        longitude: 90.4125,
        speedKmh: 18.52,
        course: 90,
        ignition: null,
      },
    });
  });

  // A worker can stop between saving and publishing. Its retry must still publish.
  it('still reports a repeated newest position as latest', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    const first = await store.save(at('10:00:00'));
    expect(await store.save(at('10:00:00'))).toEqual({ ...first, outcome: 'duplicate' });
    expect(first).toMatchObject({ latest: { fixTime: '2026-12-28T10:00:00.000Z' } });
  });

  it('keeps a late position without moving the vehicle back', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    await store.save(at('10:00:10'));
    expect(await store.save(at('10:00:00'))).toMatchObject({
      outcome: 'saved',
      latest: null,
    });
    expect((await store.latestForCompany('test-company'))[0].fixTime).toBe(
      '2026-12-28T10:00:10.000Z',
    );
    expect(await countReports()).toBe(2);
  });

  it('ends on the newest position when 20 are saved at once in mixed order', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    const seconds = Array.from({ length: 20 }, (_, i) => (i * 7) % 20);
    await Promise.all(seconds.map((s) => store.save(at(`10:00:${String(s).padStart(2, '0')}`))));
    expect(await countReports()).toBe(20);
    expect((await store.latestForCompany('test-company'))[0].fixTime).toBe(
      '2026-12-28T10:00:19.000Z',
    );
  });

  it('skips a tracker that is not registered', async () => {
    expect(await store.save(at('10:00:00'))).toEqual({ outcome: 'unregistered' });
    expect(await countReports()).toBe(0);
  });

  it('skips a position outside every assignment', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1', endsAt: time('09:00:00') });
    expect(await store.save(at('09:00:00'))).toEqual({ outcome: 'unassigned' });
    expect(await countReports()).toBe(0);
  });

  it('uses the assignment that applied at the GPS time', async () => {
    const { trackerId } = await seedVehicle(db, { uniqueId: 'phone-1' });
    const move = { trackerId, from: COMPANY, to: COMPANY_B, at: time('10:00:00') };
    const { vehicleId } = await moveTracker(db, move);

    await store.save(at('10:01:00'));
    await store.save(at('09:59:00'));

    expect(await reportsOf(COMPANY)).toMatchObject([{ recordedAt: time('09:59:00') }]);
    expect(await reportsOf(COMPANY_B)).toMatchObject([{ recordedAt: time('10:01:00') }]);
    expect((await store.latestForCompany(COMPANY_B)).map((v) => v.vehicleId)).toEqual([vehicleId]);
  });

  it('skips a report that another company saved before the assignment dates changed', async () => {
    const { trackerId } = await seedVehicle(db, { uniqueId: 'phone-1' });
    await store.save(at('10:00:00'));
    await moveTracker(db, { trackerId, from: COMPANY, to: COMPANY_B, at: time('09:00:00') });
    expect(await store.save(at('10:00:00'))).toEqual({ outcome: 'duplicate', latest: null });
  });

  it('saves a report without a location and leaves the vehicle where it was', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    await store.save(at('10:00:00'));
    expect(await store.save(withoutFix('10:05:00'))).toEqual({ outcome: 'saved', latest: null });
    expect(await store.save(withoutFix('10:05:00'))).toEqual({
      outcome: 'duplicate',
      latest: null,
    });
    const [, stored] = await reportsOf(COMPANY);
    expect(stored).toMatchObject({
      source: 'traccar',
      location: null,
      speedKmh: null,
      ignition: false,
      batteryPercent: 70,
    });
    expect((await store.latestForCompany('test-company'))[0].fixTime).toBe(
      '2026-12-28T10:00:00.000Z',
    );
  });

  it('keeps a position that has the same time as a report without a location', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    await store.save(withoutFix('10:00:00'));
    expect(await store.save(at('10:00:00'))).toMatchObject({
      outcome: 'saved',
      latest: { latitude: 23.8103 },
    });
    expect(await countReports()).toBe(2);
  });

  it('stores longitude as x and latitude as y', async () => {
    await seedVehicle(db, { uniqueId: 'phone-1' });
    await store.save(at('10:00:00'));
    const result = await executeAs(
      db,
      COMPANY,
      sql`select ST_X(location) as x, ST_Y(location) as y from telemetry`,
    );
    expect(result.rows).toEqual([{ x: 90.4125, y: 23.8103 }]);
  });
});

describe('the last signal of a tracker', () => {
  const signalOf = async (trackerId: string) => {
    const [row] = await withCompany(db, COMPANY, (tx) =>
      tx
        .select({
          at: trackers.lastSignalAt,
          location: trackers.lastLocation,
          batteryPercent: trackers.lastBatteryPercent,
        })
        .from(trackers)
        .where(sql`${trackers.id} = ${trackerId}`),
    );
    return row;
  };
  const set = (trackerId: string, change: SQL) =>
    executeAs(db, COMPANY, sql`update trackers set ${change} where id = ${trackerId}`);
  const none = { at: null, location: null, batteryPercent: null };

  it('is kept for a tracker without a vehicle', async () => {
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    expect(await store.save(at('10:00:00'))).toEqual({ outcome: 'unassigned' });
    expect(await signalOf(trackerId)).toEqual({
      at: time('10:00:00'),
      location: { x: 90.4125, y: 23.8103 },
      batteryPercent: 70,
    });
    expect(await countReports()).toBe(0);
  });

  it('is the newest report, even without a location', async () => {
    const { trackerId } = await seedVehicle(db, { uniqueId: 'phone-1' });
    await store.save(at('10:00:00'));
    await store.save(withoutFix('10:05:00'));
    await store.save(at('09:00:00'));
    expect(await signalOf(trackerId)).toMatchObject({ at: time('10:05:00'), location: null });
  });

  it('ignores a removed tracker', async () => {
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    await set(trackerId, sql`removed_at = now()`);
    expect(await store.save(at('10:00:00'))).toEqual({ outcome: 'unregistered' });
    expect(await signalOf(trackerId)).toEqual(none);
  });

  // The save finds the tracker first, then waits for the renewal that holds the row.
  it('ignores a report under a number that was renewed meanwhile', async () => {
    const trackerId = await seedTracker(db, { uniqueId: 'phone-1' });
    let saving: Promise<unknown> | undefined;
    await withCompany(db, COMPANY, async (tx) => {
      await tx.execute(sql`update trackers set unique_id = 'phone-2' where id = ${trackerId}`);
      saving = store.save(at('10:00:00'));
      await vi.waitFor(async () => {
        const { rows } = await db.execute(
          sql`select 1 from pg_locks where not granted and locktype = 'transactionid'`,
        );
        expect(rows).toHaveLength(1);
      });
    });
    await saving;
    expect(await signalOf(trackerId)).toEqual(none);
  });
});

it('lists only trackers that are assigned now', async () => {
  await seedVehicle(db, { uniqueId: 'current' });
  await seedVehicle(db, { uniqueId: 'ended', endsAt: time('09:00:00') });
  await seedVehicle(db, { uniqueId: 'not-started', startsAt: time('11:00:00') });
  expect(await store.activeTrackerIds(time('10:00:00'))).toEqual(['current']);
});

it('lists the saved reports of one tracker', async () => {
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await seedVehicle(db, { uniqueId: 'phone-2' });
  for (const clock of ['09:00:00', '10:00:00', '11:00:00']) await store.save(at(clock));
  await store.save(at('10:30:00', 'phone-2'));
  const saved = await store.savedReports('phone-1', time('09:30:00'));
  expect(saved).toEqual(new Set([at('10:00:00'), at('11:00:00')].map(reportKey)));
});

it('lists the saved reports of a tracker that has moved to another company', async () => {
  const { trackerId } = await seedVehicle(db, { uniqueId: 'phone-1' });
  await store.save(at('09:00:00'));
  await moveTracker(db, { trackerId, from: COMPANY, to: COMPANY_B, at: time('10:00:00') });
  await store.save(at('11:00:00'));
  const saved = await store.savedReports('phone-1', time('08:00:00'));
  expect(saved).toEqual(new Set([at('09:00:00'), at('11:00:00')].map(reportKey)));
});
