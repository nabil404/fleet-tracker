import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { RealtimeMessage } from '@tracker/types/realtime';
import { Redis } from 'ioredis';
import { WebSocket } from 'ws';
import { RealtimeEvents } from '@/modules/realtime/realtime-events.js';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store.js';
import { testConfig } from '@test/utils/config.js';
import { resetDb, seedVehicle, testDb } from '@test/utils/database.js';
import { trackerTelemetry } from '@test/utils/payload.js';
import { startApi } from '@test/utils/start-api.js';

const db = testDb();
const redis = new Redis(testConfig.redisUrl);
let app: INestApplication;
let sockets: WebSocket[] = [];

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await seedVehicle(db, { uniqueId: 'phone-B', companyId: 'test-company-B' });
});
afterEach(async () => {
  sockets.forEach((socket) => socket.terminate());
  sockets = [];
  await vi.waitFor(async () => expect(await subscribers()).toBe(0));
});
afterAll(async () => {
  await app.close();
  redis.disconnect();
  await db.$client.end();
});

function connect(origin = testConfig.webOrigins[0]) {
  const { port } = app.getHttpServer().address() as AddressInfo;
  const socket = new WebSocket(`ws://127.0.0.1:${port}/realtime`, { origin });
  sockets.push(socket);
  const messages: RealtimeMessage[] = [];
  socket.on('message', (data) => messages.push(JSON.parse(String(data)) as RealtimeMessage));
  return { socket, messages };
}

async function save(clock: string, uniqueId: string) {
  const fixTime = `2026-12-28T${clock}.000+00:00`;
  const saved = await app.get(TelemetryStore).save(trackerTelemetry({ fixTime }, uniqueId));
  if (saved.outcome === 'unassigned' || !saved.latest) throw new Error('not the newest');
  return saved.latest;
}

const received = (messages: RealtimeMessage[], count: number) =>
  vi.waitFor(() => expect(messages).toHaveLength(count));

async function subscribers(): Promise<number> {
  const [, count] = await redis.pubsub('NUMSUB', 'realtime:test-company');
  return Number(count);
}

it('sends the current vehicles on connect', async () => {
  const { companyId: _, ...visible } = await save('10:00:00', 'phone-1');
  const { messages } = connect();
  await received(messages, 1);
  expect(messages).toEqual([{ type: 'snapshot', vehicles: [visible] }]);
});

it('sends new positions as they happen', async () => {
  const { messages } = connect();
  await received(messages, 1);
  const { companyId: _, ...visible } = await save('10:00:00', 'phone-1');
  await app.get(RealtimeEvents).publish({ companyId: 'test-company', ...visible });
  await received(messages, 2);
  expect(messages[1]).toEqual({ type: 'position', vehicle: visible });
});

it("never sends another company's vehicle", async () => {
  await save('10:00:00', 'phone-B');
  const { messages } = connect();
  await received(messages, 1);
  await app.get(RealtimeEvents).publish(await save('10:00:01', 'phone-B'));
  const own = await save('10:00:02', 'phone-1');
  await app.get(RealtimeEvents).publish(own);
  await received(messages, 2);
  expect(messages).toMatchObject([
    { type: 'snapshot', vehicles: [] },
    { type: 'position', vehicle: { vehicleId: own.vehicleId } },
  ]);
});

it('accepts a page from every allowed origin', async () => {
  for (const origin of testConfig.webOrigins) {
    const { messages } = connect(origin);
    await received(messages, 1);
  }
});

it('refuses a page from another origin', async () => {
  const { socket, messages } = connect('https://evil.example');
  const code = await new Promise((resolve) => socket.on('close', resolve));
  expect(code).toBe(1008);
  expect(messages).toEqual([]);
});

it('closes connections when Redis goes away, so the page reconnects and catches up', async () => {
  const { socket, messages } = connect();
  await received(messages, 1);
  const closed = new Promise((resolve) => socket.on('close', resolve));
  await redis.call('CLIENT', 'KILL', 'TYPE', 'pubsub');
  expect(await closed).toBe(1011);

  const { companyId: _, ...missed } = await save('10:00:00', 'phone-1');
  const next = connect();
  await received(next.messages, 1);
  expect(next.messages).toEqual([{ type: 'snapshot', vehicles: [missed] }]);
});

it('stops listening when the last browser leaves', async () => {
  const first = connect();
  const second = connect();
  await Promise.all([received(first.messages, 1), received(second.messages, 1)]);
  expect(await subscribers()).toBe(1);
  first.socket.close();
  second.socket.close();
  await vi.waitFor(async () => expect(await subscribers()).toBe(0));
});
