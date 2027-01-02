import type { INestApplication } from '@nestjs/common';
import type { DepotDetails } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import { eq } from 'drizzle-orm';
import { invitation, member } from '@/db/schema';
import { testConfig } from '@test/utils/config';
import { COMPANY_B, resetDb, testDb } from '@test/utils/database';
import { depotBody, Fleet, UNKNOWN_ID } from '@test/utils/fleet';
import { addPerson, Browser, signedIn as signIn, type Person } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
let app: INestApplication;
let owner: Browser;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  owner = await signedIn('owner@example.com');
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const signedIn = (email: string, person?: Person) => signIn(db, app, email, person);
const list = async (query = '', browser = owner) =>
  (await browser.get(`/depots${query}`)).body as Page<DepotDetails>;
const names = async (query = '', browser = owner) =>
  (await list(query, browser)).data.map(({ name }) => name);
const read = async (id: string) => (await owner.get(`/depots/${id}`)).body as DepotDetails;
const add = async (changes: object = {}) =>
  (await owner.post('/depots', depotBody(changes))).body as DepotDetails;
const conflict = (code: string, params: object = {}) => ({
  status: 409,
  body: { error: { code, params } },
});

describe('records', () => {
  it('adds a depot and shows it', async () => {
    const location = { latitude: 23.7512, longitude: 90.4301 };
    const { status, body } = await owner.post('/depots', {
      name: ' River Depot ',
      address: ' 12 Dock Road, Dhaka ',
      location,
    });
    const depot = {
      id: expect.any(String),
      name: 'River Depot',
      address: '12 Dock Road, Dhaka',
      location,
      vehicleCount: 0,
      driverCount: 0,
    };
    expect([status, body]).toEqual([201, depot]);
    expect(await read(body.id)).toEqual(depot);
    expect((await list()).data).toEqual([depot]);
  });

  it('changes only the parts given', async () => {
    const depot = await add({ name: 'River' });
    const location = { latitude: -33.5, longitude: 151.25 };
    for (const change of [{ name: 'Hill' }, { address: '1 Hill Road' }, { location }]) {
      const before = await read(depot.id);
      const { status, body } = await owner.patch(`/depots/${depot.id}`, change);
      expect([status, body]).toEqual([200, { ...before, ...change }]);
    }
    expect(await read(depot.id)).toEqual({
      ...depot,
      name: 'Hill',
      address: '1 Hill Road',
      location,
    });
  });

  it.each([
    ['name', { name: ' ' }],
    ['address', { address: ' ' }],
    ['address', { address: undefined }],
    ['location', { location: undefined }],
    ['location.latitude', { location: { latitude: 90.1, longitude: 0 } }],
    ['location.longitude', { location: { latitude: 0, longitude: -180.1 } }],
  ])('refuses a wrong or missing %s: %j', async (field, changes) => {
    const { status, body } = await owner.post('/depots', depotBody(changes));
    expect(status).toBe(400);
    expect(Object.keys(body.error.fields)).toEqual([field]);
  });

  it('refuses a change that changes nothing', async () => {
    const { id } = await add();
    expect((await owner.patch(`/depots/${id}`, {})).status).toBe(400);
  });

  it('refuses a name in use, whatever its capitals, but not its own', async () => {
    const north = await add({ name: 'North' });
    const port = await add({ name: 'Port' });
    const taken = conflict('DEPOT_NAME_TAKEN');
    expect(await owner.post('/depots', depotBody({ name: 'NORTH' }))).toMatchObject(taken);
    expect(await owner.patch(`/depots/${port.id}`, { name: 'north' })).toMatchObject(taken);
    expect((await owner.patch(`/depots/${north.id}`, { name: 'NORTH' })).status).toBe(200);
  });
});

describe('the list', () => {
  it('is in order of name, searches name and address, and comes in pages', async () => {
    await add({ name: 'River', address: '12 Dock Road' });
    await add({ name: 'Hill', address: '3 River Lane' });
    await add({ name: 'Port', address: '9 Station Road' });
    expect(await names()).toEqual(['Hill', 'Port', 'River']);
    expect(await names('?q=RIVER')).toEqual(['Hill', 'River']);
    expect(await names('?q=station')).toEqual(['Port']);
    expect(await names('?q=%25')).toEqual([]);
    expect(await list('?q=road&limit=1&page=2')).toMatchObject({
      data: [{ name: 'River' }],
      pagination: { page: 2, limit: 1, total: 2 },
    });
  });

  it('counts the vehicles and drivers of each depot, without the removed ones', async () => {
    const fleet = await Fleet.of(owner);
    const port = await add({ name: 'Port' });
    await add({ name: 'Quiet' });
    await fleet.addVehicle();
    await fleet.addVehicle();
    await fleet.addDriver();
    await fleet.addVehicle({ depotId: port.id });
    const removed = await fleet.addVehicle({ depotId: port.id });
    await owner.delete(`/vehicles/${removed.id}`);
    for (const each of [1, 2, 3]) {
      const { id } = await fleet.addDriver({ depotId: port.id });
      if (each === 3) await owner.delete(`/drivers/${id}`);
    }
    expect((await list()).data).toMatchObject([
      { name: 'North', vehicleCount: 2, driverCount: 1 },
      { name: 'Port', vehicleCount: 1, driverCount: 2 },
      { name: 'Quiet', vehicleCount: 0, driverCount: 0 },
    ]);
    expect(await read(port.id)).toMatchObject({ vehicleCount: 1, driverCount: 2 });
  });
});

describe('removing and Undo', () => {
  it('refuses while vehicles or drivers are there, and works once they moved', async () => {
    const fleet = await Fleet.of(owner);
    const depot = `/depots/${fleet.depotId}`;
    const { id: depotId } = await add({ name: 'Port' });
    const vehicle = await fleet.addVehicle();
    const driver = await fleet.addDriver();
    expect(await owner.delete(depot)).toMatchObject(
      conflict('DEPOT_IN_USE', { vehicleCount: 1, driverCount: 1, memberCount: 0 }),
    );
    await owner.patch(`/vehicles/${vehicle.id}`, { depotId });
    expect(await owner.delete(depot)).toMatchObject(
      conflict('DEPOT_IN_USE', { vehicleCount: 0, driverCount: 1, memberCount: 0 }),
    );
    expect(await names()).toContain('North');
    await owner.patch(`/drivers/${driver.id}`, { depotId });
    expect((await owner.delete(depot)).status).toBe(204);
    expect(await names()).toEqual(['Port']);
  });

  it('refuses while a person or an open invitation has it', async () => {
    const { id: depotId } = await add();
    const { id: other } = await add({ name: 'Port' });
    const depotIds = [other, depotId];
    await addPerson(db, 'north@example.com', { role: 'dispatcher', depotIds });
    const person = { email: 'new@example.com', name: 'New', role: 'manager', depotIds };
    expect((await owner.post('/users', person)).status).toBe(201);
    const used = (memberCount: number) =>
      conflict('DEPOT_IN_USE', { vehicleCount: 0, driverCount: 0, memberCount });
    expect(await owner.delete(`/depots/${depotId}`)).toMatchObject(used(2));
    await db.update(invitation).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await owner.delete(`/depots/${depotId}`)).toMatchObject(used(1));
    // A suspended person can return, but a removed one has no claim on the depot.
    await db.update(member).set({ suspendedAt: new Date() }).where(eq(member.role, 'dispatcher'));
    expect(await owner.delete(`/depots/${depotId}`)).toMatchObject(used(1));
    await db.update(member).set({ removedAt: new Date() }).where(eq(member.role, 'dispatcher'));
    expect((await owner.delete(`/depots/${depotId}`)).status).toBe(204);
  });

  it('hides the depot everywhere, and frees its name', async () => {
    const fleet = await Fleet.of(owner);
    const { depotId } = fleet;
    const other = await add({ name: 'Port' });
    const vehicle = await fleet.addVehicle({ depotId: other.id });
    const driver = await fleet.addDriver({ depotId: other.id });
    await owner.delete(`/depots/${depotId}`);
    const answers = [
      await owner.get(`/depots/${depotId}`),
      await owner.patch(`/depots/${depotId}`, { name: 'New' }),
      await owner.delete(`/depots/${depotId}`),
      await owner.post('/vehicles', fleet.vehicleBody()),
      await owner.post('/drivers', fleet.driverBody()),
      await owner.patch(`/vehicles/${vehicle.id}`, { depotId }),
      await owner.patch(`/drivers/${driver.id}`, { depotId }),
    ];
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 404));
    expect((await owner.post('/depots', depotBody({ name: 'North' }))).status).toBe(201);
  });

  it('comes back as it was, and Undo can run twice', async () => {
    const depot = await add();
    await owner.delete(`/depots/${depot.id}`);
    for (let time = 0; time < 2; time++) {
      const { status, body } = await owner.post(`/depots/${depot.id}/restore`);
      expect([status, body]).toEqual([200, depot]);
    }
    expect((await list()).data).toEqual([depot]);
  });

  it('refuses Undo when the name was used again', async () => {
    const { id } = await add({ name: 'North' });
    await owner.delete(`/depots/${id}`);
    await add({ name: 'north' });
    expect(await owner.post(`/depots/${id}/restore`)).toMatchObject(conflict('DEPOT_NAME_TAKEN'));
  });

  it.each(['vehicles', 'drivers'])(
    'keeps removed %s out until their depot is back',
    async (kind) => {
      const fleet = await Fleet.of(owner);
      const { id } = await (kind === 'vehicles' ? fleet.addVehicle() : fleet.addDriver());
      await owner.delete(`/${kind}/${id}`);
      await owner.delete(`/depots/${fleet.depotId}`);
      expect(await owner.post(`/${kind}/${id}/restore`)).toMatchObject(
        conflict('DEPOT_REMOVED', { depotName: 'North' }),
      );
      expect((await owner.get(`/${kind}/${id}`)).status).toBe(404);
      await owner.post(`/depots/${fleet.depotId}/restore`);
      expect((await owner.post(`/${kind}/${id}/restore`)).status).toBe(200);
    },
  );
});

describe('who may do what', () => {
  it('keeps companies apart', async () => {
    const other = await signedIn('other@example.com', { companyId: COMPANY_B });
    const { id } = await add({ name: 'North' });
    expect(await names('', other)).toEqual([]);
    const answers = [
      await other.get(`/depots/${id}`),
      await other.patch(`/depots/${id}`, { name: 'Mine' }),
      await other.delete(`/depots/${id}`),
      await other.post(`/depots/${id}/restore`),
      await owner.get(`/depots/${UNKNOWN_ID}`),
    ];
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 404));
    expect((await other.post('/depots', depotBody({ name: 'North' }))).status).toBe(201);
  });

  it.each(['manager', 'dispatcher'] as const)('lets a %s read, and not change', async (role) => {
    const viewer = await signedIn('viewer@example.com', { role });
    const depot = await add({ name: 'North' });
    expect(await names('', viewer)).toEqual(['North']);
    expect((await viewer.get(`/depots/${depot.id}`)).body).toEqual(depot);
    const answers = [
      await viewer.post('/depots', depotBody({ name: 'New' })),
      await viewer.patch(`/depots/${depot.id}`, { name: 'New' }),
      await viewer.delete(`/depots/${depot.id}`),
      await viewer.post(`/depots/${depot.id}/restore`),
    ];
    expect(answers.map(({ body }) => body.error?.code)).toEqual(
      answers.map(() => 'ROLE_NOT_ALLOWED'),
    );
  });

  it('lets an admin change depots', async () => {
    const admin = await signedIn('admin@example.com', { role: 'admin' });
    const { status, body } = await admin.post('/depots', depotBody());
    expect(status).toBe(201);
    expect((await admin.delete(`/depots/${body.id}`)).status).toBe(204);
  });
});
