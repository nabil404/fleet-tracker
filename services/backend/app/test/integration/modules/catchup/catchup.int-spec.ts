import { Queue } from 'bullmq';
import { CatchupService } from '@/modules/catchup/catchup.service';
import { fromTelemetryJob, type TelemetryJob } from '@/modules/telemetry/telemetry-queue';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store';
import type { TrackerTelemetry } from '@/modules/sources/dto/tracker-telemetry.dto';
import type { TelemetrySource } from '@/modules/sources/interfaces/telemetry-source.interface';
import { testConfig } from '@test/utils/config';
import { countReports, resetDb, seedVehicle, testDb } from '@test/utils/database';
import { noFix, trackerTelemetry } from '@test/utils/payload';

const HOUR = 3_600_000;
const now = new Date('2026-12-28T10:30:00Z');
const db = testDb();
const store = new TelemetryStore(db);
// Its own queue, so no worker takes the jobs before the test sees them.
const queue = new Queue<TelemetryJob>('catchup-test', { connection: { url: testConfig.redisUrl } });

/** What the fake Traccar holds for each device. An Error makes that device fail. */
let traccar: Record<string, TrackerTelemetry[] | Error>;
const source: TelemetrySource = {
  parse: () => {
    throw new Error('Catch-up does not parse');
  },
  history: async (uniqueId: string) => {
    const found = traccar[uniqueId] ?? [];
    if (found instanceof Error) throw found;
    return found;
  },
  register: () => {
    throw new Error('Catch-up does not register');
  },
};
const catchup = new CatchupService(source, store, queue);

const minute = (m: number, uniqueId = 'phone-1') =>
  trackerTelemetry(
    { fixTime: `2026-12-28T10:${String(m).padStart(2, '0')}:00.000+00:00` },
    uniqueId,
  );

async function saveQueued() {
  for (const job of await queue.getWaiting()) await store.save(fromTelemetryJob(job.data));
  await queue.obliterate({ force: true });
}

beforeEach(async () => {
  traccar = {};
  await resetDb(db);
  await queue.obliterate({ force: true });
  await seedVehicle(db, { uniqueId: 'phone-1' });
});
afterAll(async () => {
  await queue.obliterate({ force: true });
  await queue.close();
  await db.$client.end();
});

it('queues only missing positions', async () => {
  traccar['phone-1'] = [1, 2, 3, 4, 5].map((m) => minute(m));
  for (const m of [1, 3, 5]) await store.save(minute(m));
  expect(await catchup.run(HOUR, now)).toEqual({ queued: 2, failedTrackers: 0 });
  const queued = (await queue.getWaiting()).map((job) => job.data.recordedAt);
  expect(queued.sort()).toEqual(
    [minute(2), minute(4)].map((report) => report.recordedAt.toISOString()),
  );
});

it('queues a position once when Traccar lists it twice', async () => {
  traccar['phone-1'] = [minute(1), minute(1)];
  expect((await catchup.run(HOUR, now)).queued).toBe(1);
});

it('queues nothing on a second run', async () => {
  traccar['phone-1'] = [minute(1), minute(2)];
  await catchup.run(HOUR, now);
  await saveQueued();
  expect((await catchup.run(HOUR, now)).queued).toBe(0);
});

it('recovers a report without a GPS fix once, even when its time is just after the run', async () => {
  const report = trackerTelemetry(noFix('2026-12-28T10:30:20.000+00:00'));
  traccar['phone-1'] = [report];
  expect((await catchup.run(HOUR, now)).queued).toBe(1);
  await saveQueued();
  expect((await catchup.run(HOUR, now)).queued).toBe(0);
});

it('recovers a position when only a report without a fix is saved for that time', async () => {
  await store.save({ ...minute(1), location: null });
  traccar['phone-1'] = [minute(1)];
  expect((await catchup.run(HOUR, now)).queued).toBe(1);
});

it('continues when one tracker fails', async () => {
  await seedVehicle(db, { uniqueId: 'phone-2' });
  traccar['phone-1'] = new Error('Traccar answered 500');
  traccar['phone-2'] = [minute(1, 'phone-2')];
  expect(await catchup.run(HOUR, now)).toEqual({ queued: 1, failedTrackers: 1 });
});

it('adds recovered positions to the history without moving the vehicle back', async () => {
  await store.save(minute(20));
  traccar['phone-1'] = [minute(1), minute(2), minute(20)];
  await catchup.run(HOUR, now);
  await saveQueued();
  expect(await countReports(db)).toBe(3);
  expect((await store.latestForCompany('test-company'))[0].fixTime).toBe(
    '2026-12-28T10:20:00.000Z',
  );
});
