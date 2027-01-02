import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { RealtimeMessage } from '@tracker/types/realtime';
import { Redis } from 'ioredis';
import { WebSocket } from 'ws';
import { member, session } from '@/db/schema';
import { RealtimeEvents } from '@/modules/realtime/realtime-events';
import { RealtimeGateway } from '@/modules/realtime/realtime.gateway';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, resetDb, seedVehicle, testDb } from '@test/utils/database';
import { addPerson, Browser } from '@test/utils/people';
import { trackerTelemetry } from '@test/utils/payload';
import { startApi } from '@test/utils/start-api';

const db = testDb();
const redis = new Redis(testConfig.redisUrl);
let app: INestApplication;
let sockets: WebSocket[] = [];
let ana: Browser;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  await seedVehicle(db, { uniqueId: 'phone-1' });
  await seedVehicle(db, { uniqueId: 'phone-B', companyId: COMPANY_B });
  await addPerson(db, 'ana@example.com', { role: 'dispatcher' });
  ana = new Browser(app);
  await ana.signIn('ana@example.com');
});
afterEach(async () => {
  sockets.forEach((socket) => socket.terminate());
  sockets = [];
  await vi.waitFor(async () => expect(await subscribers()).toBe(0));
  await vi.waitFor(async () => expect(await subscribers(COMPANY_B)).toBe(0));
});
afterAll(async () => {
  await app.close();
  redis.disconnect();
  await db.$client.end();
});

function connect({ origin = testConfig.webOrigins[0], browser = ana } = {}) {
  const { port } = app.getHttpServer().address() as AddressInfo;
  const socket = new WebSocket(`ws://127.0.0.1:${port}/realtime`, {
    origin,
    headers: { Cookie: browser.cookie },
  });
  sockets.push(socket);
  const messages: RealtimeMessage[] = [];
  socket.on('message', (data) =>
    messages.push(JSON.parse((data as Buffer).toString()) as RealtimeMessage),
  );
  return { socket, messages };
}

async function save(clock: string, uniqueId: string) {
  const fixTime = `2026-12-28T${clock}.000+00:00`;
  const saved = await app.get(TelemetryStore).save(trackerTelemetry({ fixTime }, uniqueId));
  if (!('latest' in saved) || !saved.latest) throw new Error('not the newest');
  return saved.latest;
}

const received = (messages: RealtimeMessage[], count: number) =>
  vi.waitFor(() => expect(messages).toHaveLength(count));

const closeCode = (socket: WebSocket) => new Promise((resolve) => socket.on('close', resolve));

async function subscribers(companyId = COMPANY): Promise<number> {
  const [, count] = await redis.pubsub('NUMSUB', `realtime:${companyId}`);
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
    const { messages } = connect({ origin });
    await received(messages, 1);
  }
});

it('refuses a page from another origin', async () => {
  const { socket, messages } = connect({ origin: 'https://evil.example' });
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

it('refuses a browser without a session', async () => {
  const { socket, messages } = connect({ browser: new Browser(app) });
  expect(await closeCode(socket)).toBe(4401);
  expect(messages).toEqual([]);
});

it('refuses a person who is in no company', async () => {
  await addPerson(db, 'bob@example.com', { companyId: null });
  const bob = new Browser(app);
  await bob.signIn('bob@example.com');
  const { socket, messages } = connect({ browser: bob });
  expect(await closeCode(socket)).toBe(4403);
  expect(messages).toEqual([]);
});

it('serves two companies at once, each with its own vehicles', async () => {
  await addPerson(db, 'bob@example.com', { companyId: COMPANY_B });
  const bob = new Browser(app);
  await bob.signIn('bob@example.com');
  const own = connect();
  const other = connect({ browser: bob });
  await Promise.all([received(own.messages, 1), received(other.messages, 1)]);
  const [a, b] = [await save('10:00:00', 'phone-1'), await save('10:00:00', 'phone-B')];
  await app.get(RealtimeEvents).publish(a);
  await app.get(RealtimeEvents).publish(b);
  await Promise.all([received(own.messages, 2), received(other.messages, 2)]);
  expect(own.messages[1]).toMatchObject({ vehicle: { vehicleId: a.vehicleId } });
  expect(other.messages[1]).toMatchObject({ vehicle: { vehicleId: b.vehicleId } });
});

describe('recheck', () => {
  it.each([
    ['signs out', 4401, () => ana.post('/auth/sign-out')],
    ['leaves the company', 4403, () => db.delete(member)],
    ['is suspended', 4403, () => db.update(member).set({ suspendedAt: new Date() })],
    ['is removed', 4403, () => db.update(member).set({ removedAt: new Date() })],
    [
      'has a session that ran out',
      4401,
      () => db.update(session).set({ expiresAt: new Date(Date.now() - 1000) }),
    ],
  ])('ends the connection when the person %s', async (_, code, change) => {
    const { socket, messages } = connect();
    await received(messages, 1);
    const closed = closeCode(socket);
    await change();
    await app.get(RealtimeGateway).recheck();
    expect(await closed).toBe(code);
  });

  it('leaves everyone else connected', async () => {
    const { socket, messages } = connect();
    await received(messages, 1);
    await app.get(RealtimeGateway).recheck();
    await app.get(RealtimeEvents).publish(await save('10:00:00', 'phone-1'));
    await received(messages, 2);
    expect(socket.readyState).toBe(WebSocket.OPEN);
  });
});
