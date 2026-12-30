import { getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import { QueueEvents, type Queue } from 'bullmq';
import { CONFIG } from '@/config/config.js';
import { telemetry } from '@/db/schema.js';
import { RealtimeEvents } from '@/modules/realtime/realtime-events.js';
import {
  TELEMETRY_QUEUE,
  telemetryJobOptions,
  toTelemetryJob,
} from '@/modules/telemetry/telemetry-queue.js';
import type { VehiclePosition } from '@/modules/telemetry/telemetry-store.js';
import { WorkerModule } from '@/worker.module.js';
import { testConfig } from '@test/utils/config.js';
import { resetDb, seedVehicle, testDb } from '@test/utils/database.js';
import { noFix, trackerTelemetry } from '@test/utils/payload.js';

const db = testDb();
let worker: TestingModule;
let queue: Queue;
let queueEvents: QueueEvents;
let realtime: RealtimeEvents;
let received: VehiclePosition[];
let unsubscribe: () => Promise<void>;

beforeAll(async () => {
  worker = await Test.createTestingModule({ imports: [WorkerModule] })
    .overrideProvider(CONFIG)
    .useValue(testConfig)
    .compile();
  worker.useLogger(false);
  await worker.init();
  queue = worker.get(getQueueToken(TELEMETRY_QUEUE));
  realtime = worker.get(RealtimeEvents);
  queueEvents = new QueueEvents(TELEMETRY_QUEUE, { connection: { url: testConfig.redisUrl } });
  await queueEvents.waitUntilReady();
});
beforeEach(async () => {
  await resetDb(db);
  received = [];
  unsubscribe = await realtime.subscribe(
    'test-company',
    (vehicle) => received.push(vehicle),
    () => {},
  );
});
afterEach(async () => {
  vi.restoreAllMocks();
  await unsubscribe();
});
afterAll(async () => {
  await queueEvents.close();
  await worker.close();
  await db.$client.end();
});

/** Queues a report and waits until the worker has finished with it. */
async function process(overrides: Record<string, unknown> = {}, uniqueId = 'phone-1') {
  const data = toTelemetryJob(trackerTelemetry(overrides, uniqueId));
  const job = await queue.add('telemetry', data, telemetryJobOptions);
  await job.waitUntilFinished(queueEvents, 10_000);
}
const arrived = (count: number) => vi.waitFor(() => expect(received).toHaveLength(count));
const countReports = () => db.$count(telemetry);

it('saves and publishes a new position', async () => {
  const { vehicleId } = await seedVehicle(db, { uniqueId: 'phone-1' });
  await process();
  await arrived(1);
  expect(received[0]).toMatchObject({ vehicleId, speedKmh: 18.52 });
  expect(await countReports()).toBe(1);
});

it('does not publish a late position', async () => {
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await process();
  await process({ fixTime: '2026-12-28T09:00:00.000+00:00' });
  await process({ fixTime: '2026-12-28T11:00:00.000+00:00' });
  await arrived(2);
  expect(received.map((v) => v.fixTime)).toEqual([
    '2026-12-28T10:00:00.000Z',
    '2026-12-28T11:00:00.000Z',
  ]);
  expect(await countReports()).toBe(3);
});

it('saves a report without a GPS fix but does not publish it', async () => {
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await process(noFix('2026-12-28T10:30:00.000+00:00'));
  await process();
  await arrived(1);
  expect(received[0].fixTime).toBe('2026-12-28T10:00:00.000Z');
  expect(await countReports()).toBe(2);
});

it('publishes again when a job is retried after saving', async () => {
  await seedVehicle(db, { uniqueId: 'phone-1' });
  vi.spyOn(realtime, 'publish').mockRejectedValueOnce(new Error('Redis went away'));
  await process();
  await arrived(1);
  expect(await countReports()).toBe(1);
});

it('finishes jobs from unknown trackers and carries on', async () => {
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await process({}, 'stranger');
  await process();
  await arrived(1);
  expect(await countReports()).toBe(1);
});

it('sends a message only to its own company', async () => {
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await seedVehicle(db, { uniqueId: 'phone-B', companyId: 'test-company-B' });
  await process({}, 'phone-B');
  await process();
  await arrived(1);
  expect(received[0].companyId).toBe('test-company');
});
