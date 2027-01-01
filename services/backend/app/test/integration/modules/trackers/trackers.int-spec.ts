import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { Tracker, TrackerList } from '@tracker/types/trackers';
import { sql } from 'drizzle-orm';
import { vehicles } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { TelemetryStore } from '@/modules/telemetry/telemetry-store';
import { testConfig } from '@test/utils/config';
import {
  COMPANY,
  COMPANY_B,
  countReports,
  executeAs,
  resetDb,
  seedTracker,
  seedVehicle,
  testDb,
} from '@test/utils/database';
import { trackerTelemetry } from '@test/utils/payload';
import { addPerson, Browser, signedIn } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
const store = new TelemetryStore(db);
let app: INestApplication;
let owner: Browser;

/** Stands in for Traccar's API: keeps the devices it was asked to add. */
let traccar: Server;
let registered: string[];
let traccarDown: boolean;

beforeAll(async () => {
  traccar = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      if (!traccarDown) registered.push((JSON.parse(body) as { uniqueId: string }).uniqueId);
      response.writeHead(traccarDown ? 500 : 200).end('{}');
    });
  });
  await new Promise<void>((ready) => traccar.listen(0, '127.0.0.1', ready));
  const { port } = traccar.address() as AddressInfo;
  app = await startApi({ ...testConfig, traccarUrl: `http://127.0.0.1:${port}` });
});
beforeEach(async () => {
  registered = [];
  traccarDown = false;
  await resetDb(db);
  await addPerson(db, 'owner@example.com');
  owner = new Browser(app);
  await owner.signIn('owner@example.com');
});
afterAll(async () => {
  await app.close();
  traccar.close();
  await db.$client.end();
});

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

const addVehicle = async (name: string, companyId = COMPANY) => {
  const [{ id }] = await withCompany(db, companyId, (tx) =>
    tx.insert(vehicles).values({ companyId, name }).returning(),
  );
  return id;
};
/** With its number, because an owner adds it. */
const add = async (phoneNumber: string): Promise<Required<Tracker>> => {
  const { status, body } = await owner.post('/trackers', { phoneNumber });
  expect(status).toBe(201);
  return body as Required<Tracker>;
};
const list = async () => (await owner.get('/trackers')).body.data as Tracker[];
const link = (id: string, vehicleId: string | null) =>
  owner.put(`/trackers/${id}/vehicle`, { vehicleId });
const history = async (id: string) =>
  (await owner.get(`/trackers/${id}/history`)).body.data as unknown[];
/** Saves a report that the tracker sends now, as the worker does. */
const report = (number: string, time = new Date()) =>
  store.save(
    trackerTelemetry({ fixTime: time.toISOString(), attributes: { batteryLevel: 84 } }, number),
  );

describe('adding a tracker', () => {
  it('makes a number, adds it to Traccar and lists it', async () => {
    const tracker = await add(' 555-0366 ');
    expect(tracker).toEqual({
      id: expect.any(String),
      number: expect.stringMatching(/^[1-9]\d{15}$/),
      phoneNumber: '555-0366',
      status: 'waiting',
      numberEnd: tracker.number.slice(-4),
      vehicle: null,
      depotId: null,
      lastSignal: null,
    });
    expect(registered).toEqual([tracker.number]);
    expect(await list()).toEqual([tracker]);
  });

  it('saves nothing when Traccar does not answer', async () => {
    traccarDown = true;
    const { status, body } = await owner.post('/trackers', { phoneNumber: '555-0366' });
    expect([status, body.error.code]).toEqual([503, 'GPS_GATEWAY_UNAVAILABLE']);
    expect(await list()).toEqual([]);
  });

  it.each(['', 'abc', '12', '1'.repeat(21)])(
    'refuses the phone number "%s"',
    async (phoneNumber) => {
      const { status, body } = await owner.post('/trackers', { phoneNumber });
      expect(status).toBe(400);
      expect(Object.keys(body.error.fields)).toEqual(['phoneNumber']);
      expect(registered).toEqual([]);
    },
  );

  it('refuses a phone number in use, however it is written', async () => {
    const { id } = await add('555-0366');
    const again = () => owner.post('/trackers', { phoneNumber: '555 0366' });
    expect(await again()).toMatchObject({
      status: 409,
      body: { error: { code: 'TRACKER_PHONE_TAKEN', params: {} } },
    });
    await link(id, await addVehicle('Truck 1'));
    expect((await again()).body.error.params).toEqual({ vehicleName: 'Truck 1' });
    expect(registered).toHaveLength(1);
  });

  it('adds one tracker when the same phone number is sent twice at once', async () => {
    const answers = await Promise.all(
      [1, 2].map(() => owner.post('/trackers', { phoneNumber: '555-0366' })),
    );
    expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([201, 409]));
    expect(await list()).toHaveLength(1);
  });

  it('gives the settings for the phone app', async () => {
    const { id, number } = await add('555-0366');
    expect((await owner.get(`/trackers/${id}/setup`)).body).toEqual({
      link: `https://gps.example/?id=${number}&accuracy=highest&interval=30&heartbeat=300`,
      serverUrl: 'https://gps.example/',
      number,
      accuracy: 'highest',
      intervalSeconds: 30,
      heartbeatSeconds: 300,
    });
  });

  it('shows the first signal before there is a vehicle', async () => {
    const { id, number } = await add('555-0366');
    const at = new Date();
    await report(number, at);
    expect((await owner.get(`/trackers/${id}`)).body).toMatchObject({
      status: 'connected',
      vehicle: null,
      lastSignal: {
        at: at.toISOString(),
        location: { latitude: 23.8103, longitude: 90.4125 },
        batteryPercent: 84,
      },
    });
  });
});

describe('the list of trackers', () => {
  const page = async (query = '') => (await owner.get(`/trackers?${query}`)).body as TrackerList;
  const phones = ({ data }: TrackerList) => data.map(({ phoneNumber }) => phoneNumber);

  it('comes in pages, newest first, without gaps or repeats', async () => {
    const added: string[] = [];
    for (const n of [1, 2, 3, 4, 5]) added.unshift((await add(`555-000${n}`)).id);
    // Rows with the same time must still have one order.
    await executeAs(db, COMPANY, sql`update trackers set created_at = now()`);
    const pages = [
      await page('limit=2'),
      await page('limit=2&page=2'),
      await page('limit=2&page=3'),
    ];
    expect(pages.map(({ data }) => data.length)).toEqual([2, 2, 1]);
    expect(new Set(pages.flatMap(({ data }) => data.map(({ id }) => id)))).toEqual(new Set(added));
    expect(pages[1].pagination).toEqual({ page: 2, limit: 2, total: 5 });
    expect(await page('page=9')).toMatchObject({
      data: [],
      pagination: { page: 9, limit: 20, total: 5 },
    });
  });

  it.each(['page=0', 'page=x', 'limit=0', 'limit=101', 'status=lost', 'linked=maybe'])(
    'refuses ?%s',
    async (query) => {
      const { status, body } = await owner.get(`/trackers?${query}`);
      expect(status).toBe(400);
      expect(Object.keys(body.error.fields)).toEqual([query.split('=')[0]]);
    },
  );

  /** One tracker of each status. The connected one is on a vehicle. */
  const addOfEachStatus = async () => {
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);
    const connected = await add('555-0001');
    await link(connected.id, await addVehicle('Truck 100%'));
    await report(connected.number, minutesAgo(14));
    await report((await add('555-0002')).number, minutesAgo(16));
    await add('555-0003');
    const faulty = await add('555-0004');
    await report(faulty.number);
    await owner.patch(`/trackers/${faulty.id}`, { faulty: true });
    return connected;
  };
  const counts = { all: 4, connected: 1, waiting: 1, offline: 1, faulty: 1, notLinked: 3 };

  it('can show one status, or trackers on no vehicle', async () => {
    await addOfEachStatus();
    expect(phones(await page('status=connected'))).toEqual(['555-0001']);
    expect(phones(await page('status=offline'))).toEqual(['555-0002']);
    expect(phones(await page('status=waiting'))).toEqual(['555-0003']);
    expect(phones(await page('status=faulty'))).toEqual(['555-0004']);
    expect(phones(await page('linked=true'))).toEqual(['555-0001']);
    const notLinked = await page('linked=false&limit=1');
    expect(phones(notLinked)).toEqual(['555-0004']);
    // The total is for the open tab. The counts are for every tab.
    expect(notLinked.pagination.total).toBe(3);
    expect(notLinked.counts).toEqual(counts);
  });

  it('is searched by number, phone number and vehicle, and so are its counts', async () => {
    const { number } = await addOfEachStatus();
    for (const q of [number.slice(3, 12), '0001', 'tRUCK', '100%']) {
      expect(phones(await page(`q=${encodeURIComponent(q)}`)), q).toEqual(['555-0001']);
    }
    expect((await page('q=truck&status=faulty')).counts).toEqual({
      all: 1,
      connected: 1,
      waiting: 0,
      offline: 0,
      faulty: 0,
      notLinked: 0,
    });
    // Not wildcards.
    expect(phones(await page('q=_'))).toEqual([]);
  });
});

describe('changing a tracker', () => {
  it('changes the phone number and the faulty mark', async () => {
    const { id } = await add('555-0366');
    await add('555-0367');
    const path = `/trackers/${id}`;
    expect((await owner.patch(path, { phoneNumber: '555-0368' })).body.phoneNumber).toBe(
      '555-0368',
    );
    expect((await owner.patch(path, { phoneNumber: '5550368' })).status).toBe(200);
    expect((await owner.patch(path, { phoneNumber: '555-0367' })).status).toBe(409);
    expect((await owner.patch(path, { faulty: true })).body.status).toBe('faulty');
    expect((await owner.patch(path, { faulty: false })).body.status).toBe('waiting');
    expect((await owner.patch(path)).status).toBe(400);
  });

  it('stops the old number at once after a renewal, and keeps the vehicle', async () => {
    const { id, number } = await add('555-0366');
    await link(id, await addVehicle('Truck 1'));
    await report(number);
    const renewed = (await owner.post(`/trackers/${id}/renew-number`)).body as Required<Tracker>;
    expect(renewed.number).not.toBe(number);
    expect(renewed).toMatchObject({
      status: 'waiting',
      vehicle: { name: 'Truck 1' },
      lastSignal: null,
    });
    expect(registered).toEqual([number, renewed.number]);

    expect(await report(number)).toEqual({ outcome: 'unregistered' });
    expect((await list())[0].status).toBe('waiting');
    expect(await report(renewed.number)).toMatchObject({ outcome: 'saved' });
    expect((await list())[0].status).toBe('connected');
    expect(await countReports(db)).toBe(2);
    expect(await history(id)).toMatchObject([{ type: 'numberRenewed' }, { type: 'vehicle' }]);
  });

  it('keeps the old number when Traccar does not answer', async () => {
    const tracker = await add('555-0366');
    traccarDown = true;
    expect((await owner.post(`/trackers/${tracker.id}/renew-number`)).status).toBe(503);
    expect(await list()).toEqual([tracker]);
  });
});

describe('the vehicle of a tracker', () => {
  it('is linked, changed and unlinked, and history keeps each one', async () => {
    const { id } = await add('555-0366');
    const [first, second] = [await addVehicle('Truck 1'), await addVehicle('Truck 2')];
    expect((await link(id, first)).body.vehicle).toEqual({ id: first, name: 'Truck 1' });
    // Repeating it changes nothing.
    expect((await link(id, first)).status).toBe(200);
    expect((await link(id, second)).body.vehicle).toEqual({ id: second, name: 'Truck 2' });
    expect((await link(id, null)).body.vehicle).toBeNull();
    expect(await history(id)).toEqual([
      {
        type: 'vehicle',
        vehicle: { id: second, name: 'Truck 2' },
        from: expect.any(String),
        until: expect.any(String),
      },
      {
        type: 'vehicle',
        vehicle: { id: first, name: 'Truck 1' },
        from: expect.any(String),
        until: expect.any(String),
      },
    ]);
  });

  it('is on the live map from the next report', async () => {
    const { id, number } = await add('555-0366');
    await link(id, await addVehicle('Truck 1'));
    expect(await report(number)).toMatchObject({ latest: { vehicleName: 'Truck 1' } });
  });

  it('goes to only one of two people who link it at once', async () => {
    const [a, b] = [await add('555-0366'), await add('555-0367')];
    const vehicleId = await addVehicle('Truck 1');
    const answers = await Promise.all([link(a.id, vehicleId), link(b.id, vehicleId)]);
    expect(answers.map(({ status }) => status)).toEqual(expect.arrayContaining([200, 409]));
    const refused = answers.find(({ status }) => status === 409)!;
    expect(refused.body.error.code).toBe('VEHICLE_HAS_TRACKER');
  });

  it('gets a spare tracker, and the old one is marked faulty', async () => {
    const [old, spare] = [await add('555-0366'), await add('555-0367')];
    const vehicleId = await addVehicle('Truck 1');
    const replace = (id: string, trackerId: string) =>
      owner.post(`/trackers/${id}/replace`, { trackerId });

    // The old one is on no vehicle yet.
    expect((await replace(old.id, spare.id)).status).toBe(409);
    await link(old.id, vehicleId);
    expect((await replace(old.id, old.id)).status).toBe(409);
    expect((await replace(old.id, spare.id)).body).toMatchObject({
      id: spare.id,
      vehicle: { id: vehicleId },
    });
    expect((await owner.get(`/trackers/${old.id}`)).body).toMatchObject({
      status: 'faulty',
      vehicle: null,
    });
    // The old one is faulty now, so it cannot go back.
    expect((await replace(spare.id, old.id)).status).toBe(409);
  });

  it('is chosen from the list of vehicles', async () => {
    const second = await addVehicle('Truck 2');
    const first = await addVehicle('Truck 1');
    await addVehicle('Truck of B', COMPANY_B);
    expect((await owner.get('/vehicles')).body).toMatchObject({
      data: [
        { id: first, name: 'Truck 1' },
        { id: second, name: 'Truck 2' },
      ],
      pagination: { page: 1, limit: 20, total: 2 },
    });
  });

  it('can be looked for by name, page by page, among those without a tracker', async () => {
    const names = ['Truck 1', 'Truck 2', 'Truck 3', 'Van 1'];
    const ids: string[] = [];
    for (const name of names) ids.push(await addVehicle(name));
    const { id } = await add('555-0366');
    await link(id, ids[0]);
    const search = async (query: string) => {
      const { data, pagination } = (await owner.get(`/vehicles?${query}`)).body;
      return [(data as { name: string }[]).map(({ name }) => name), pagination.total];
    };
    expect(await search('q=tRUCK&hasTracker=false')).toEqual([['Truck 2', 'Truck 3'], 2]);
    expect(await search('hasTracker=true')).toEqual([['Truck 1'], 1]);
    expect(await search('q=truck&limit=2&page=2')).toEqual([['Truck 3'], 3]);
    // A vehicle is free again once its tracker leaves.
    await link(id, null);
    expect(await search('hasTracker=true')).toEqual([[], 0]);
  });
});

it('gives the history of a tracker in pages', async () => {
  const { id } = await add('555-0366');
  const vehicleId = await addVehicle('Truck 1');
  await link(id, vehicleId);
  await owner.post(`/trackers/${id}/renew-number`);
  await link(id, null);
  await link(id, vehicleId);
  const page = async (n: number) =>
    (await owner.get(`/trackers/${id}/history?limit=2&page=${n}`)).body;
  expect(await page(1)).toMatchObject({
    data: [{ type: 'vehicle', until: null }, { type: 'numberRenewed' }],
    pagination: { page: 1, limit: 2, total: 3 },
  });
  expect(await page(2)).toMatchObject({
    data: [{ type: 'vehicle', vehicle: { id: vehicleId, name: 'Truck 1' } }],
    pagination: { total: 3 },
  });
});

describe('removing a tracker', () => {
  it('hides it, stops its reports and keeps the past ones', async () => {
    const { id, number } = await add('555-0366');
    await link(id, await addVehicle('Truck 1'));
    await report(number);
    expect((await owner.delete(`/trackers/${id}`)).status).toBe(204);
    expect(await list()).toEqual([]);
    expect((await owner.get(`/trackers/${id}`)).status).toBe(404);
    expect((await owner.delete(`/trackers/${id}`)).status).toBe(404);
    expect(await report(number)).toEqual({ outcome: 'unregistered' });
    expect(await countReports(db)).toBe(1);
    // The phone can be added again.
    await add('555-0366');
  });

  it('can be undone, with the same vehicle and an unbroken history', async () => {
    const { id } = await add('555-0366');
    const { body: before } = await link(id, await addVehicle('Truck 1'));
    await owner.delete(`/trackers/${id}`);
    expect((await owner.post(`/trackers/${id}/restore`)).body).toEqual(before);
    expect(await history(id)).toMatchObject([{ until: null }]);
    // Undoing twice changes nothing.
    expect((await owner.post(`/trackers/${id}/restore`)).body).toEqual(before);
  });

  it('comes back without the vehicle when another tracker is on it by now', async () => {
    const [removed, other] = [await add('555-0366'), await add('555-0367')];
    const vehicleId = await addVehicle('Truck 1');
    await link(removed.id, vehicleId);
    await owner.delete(`/trackers/${removed.id}`);
    expect((await link(other.id, vehicleId)).status).toBe(200);
    expect(await owner.post(`/trackers/${removed.id}/restore`)).toMatchObject({
      status: 200,
      body: { id: removed.id, vehicle: null },
    });
  });

  it('does not come back when its phone number is in use by now', async () => {
    const { id } = await add('555-0366');
    await owner.delete(`/trackers/${id}`);
    await add('555-0366');
    const { status, body } = await owner.post(`/trackers/${id}/restore`);
    expect([status, body.error.code]).toEqual([409, 'TRACKER_PHONE_TAKEN']);
  });
});

describe('who may use trackers', () => {
  /** Every tracker route, for one tracker. */
  const routes = (id: string, vehicleId: string, spareId: string) =>
    [
      ['get', `/trackers/${id}`],
      ['get', `/trackers/${id}/setup`],
      ['get', `/trackers/${id}/history`],
      ['patch', `/trackers/${id}`, { faulty: true }],
      ['put', `/trackers/${id}/vehicle`, { vehicleId }],
      ['post', `/trackers/${id}/replace`, { trackerId: spareId }],
      ['post', `/trackers/${id}/renew-number`],
      ['post', `/trackers/${id}/restore`],
      ['delete', `/trackers/${id}`],
    ] as const;
  const call = (browser: Browser, [method, path, body]: ReturnType<typeof routes>[number]) =>
    browser[method](path, body);

  it('lets a dispatcher read, and refuses every change and the setup', async () => {
    const { id } = await add('555-0366');
    const dispatcher = await signedIn(db, app, 'dispatcher@example.com', { role: 'dispatcher' });
    const answers = [await dispatcher.post('/trackers', { phoneNumber: '555-0367' })];
    const open = [`/trackers/${id}`, `/trackers/${id}/history`];
    for (const route of routes(id, UNKNOWN_ID, UNKNOWN_ID)) {
      if (!open.includes(route[1]) || route[0] !== 'get') {
        answers.push(await call(dispatcher, route));
      }
    }
    expect(answers).toHaveLength(8);
    for (const { status, body } of answers) {
      expect([status, body.error.code]).toEqual([403, 'ROLE_NOT_ALLOWED']);
    }
    for (const path of ['/trackers', ...open]) {
      expect((await dispatcher.get(path)).status, path).toBe(200);
    }
  });

  it('never gives a dispatcher more than the last 4 digits of a number', async () => {
    const { id, number } = await add('555-0366');
    await link(id, await addVehicle('Truck 1'));
    const dispatcher = await signedIn(db, app, 'dispatcher@example.com', { role: 'dispatcher' });
    for (const path of ['/trackers', `/trackers/${id}`, `/trackers/${id}/history`, '/vehicles']) {
      expect((await dispatcher.get(path)).text, path).not.toContain(number.slice(0, 12));
    }
    expect((await dispatcher.get(`/trackers/${id}`)).body.numberEnd).toBe(number.slice(-4));
    const found = async (browser: Browser, q: string) =>
      (await browser.get(`/trackers?q=${q}`)).body.counts.all as number;
    // Otherwise a search would find the number, digit by digit.
    expect(await found(dispatcher, number.slice(0, 6))).toBe(0);
    expect(await found(dispatcher, number.slice(-5))).toBe(0);
    expect(await found(dispatcher, number.slice(-4))).toBe(1);
    expect(await found(owner, number.slice(0, 6))).toBe(1);
  });

  it('needs a session', async () => {
    expect((await new Browser(app).get('/trackers')).status).toBe(401);
    expect((await new Browser(app).get('/vehicles')).status).toBe(401);
  });

  it("hides another company's trackers and vehicles", async () => {
    const theirs = await seedVehicle(db, { uniqueId: 'phone-B', companyId: COMPANY_B });
    const before = await executeAs(db, COMPANY_B, sql`select * from trackers`);
    expect(await list()).toEqual([]);
    for (const route of routes(theirs.trackerId, theirs.vehicleId, UNKNOWN_ID)) {
      expect((await call(owner, route)).status, `${route[0]} ${route[1]}`).toBe(404);
    }
    const mine = await add('555-0366');
    expect((await link(mine.id, theirs.vehicleId)).status).toBe(404);
    await link(mine.id, await addVehicle('Truck 1'));
    const spare = await seedTracker(db, { uniqueId: 'spare-B', companyId: COMPANY_B });
    const replaced = await owner.post(`/trackers/${mine.id}/replace`, { trackerId: spare });
    expect(replaced.status).toBe(404);
    const after = await executeAs(
      db,
      COMPANY_B,
      sql`select * from trackers where unique_id = 'phone-B'`,
    );
    expect(after.rows).toEqual(before.rows);
  });

  it('lets two companies use the same phone number', async () => {
    await add('555-0366');
    await addPerson(db, 'owner-b@example.com', { companyId: COMPANY_B });
    const other = new Browser(app);
    await other.signIn('owner-b@example.com');
    expect((await other.post('/trackers', { phoneNumber: '555-0366' })).status).toBe(201);
  });
});
