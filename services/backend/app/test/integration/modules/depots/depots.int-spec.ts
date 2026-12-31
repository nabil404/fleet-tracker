import type { INestApplication } from '@nestjs/common';
import { testConfig } from '@test/utils/config';
import { COMPANY_B, resetDb, testDb } from '@test/utils/database';
import { addPerson, Browser } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
let app: INestApplication;
let owner: Browser;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  await addPerson(db, 'owner@example.com');
  owner = new Browser(app);
  await owner.signIn('owner@example.com');
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const names = async (browser = owner) =>
  ((await browser.get('/depots')).body.data as { name: string }[]).map(({ name }) => name);

it('adds, renames and lists depots by name', async () => {
  const { status, body } = await owner.post('/depots', { name: ' River Depot ' });
  expect([status, body]).toEqual([201, { id: expect.any(String), name: 'River Depot' }]);
  await owner.post('/depots', { name: 'Port Depot' });
  expect(await names()).toEqual(['Port Depot', 'River Depot']);
  expect((await owner.patch(`/depots/${body.id}`, { name: 'Hill Depot' })).status).toBe(200);
  expect(await names()).toEqual(['Hill Depot', 'Port Depot']);
});

it('refuses a name in use, whatever its capitals, but not its own', async () => {
  const { body: north } = await owner.post('/depots', { name: 'North' });
  const { body: port } = await owner.post('/depots', { name: 'Port' });
  const taken = { status: 409, body: { error: { code: 'DEPOT_NAME_TAKEN' } } };
  expect(await owner.post('/depots', { name: 'NORTH' })).toMatchObject(taken);
  expect(await owner.patch(`/depots/${port.id}`, { name: 'north' })).toMatchObject(taken);
  expect((await owner.patch(`/depots/${north.id}`, { name: 'NORTH' })).status).toBe(200);
});

it('refuses an empty name', async () => {
  expect((await owner.post('/depots', { name: ' ' })).body.error.fields).toHaveProperty('name');
});

it('keeps companies apart', async () => {
  await addPerson(db, 'other@example.com', { companyId: COMPANY_B });
  const other = new Browser(app);
  await other.signIn('other@example.com');
  const { body } = await owner.post('/depots', { name: 'North' });
  expect(await names(other)).toEqual([]);
  expect((await other.patch(`/depots/${body.id}`, { name: 'Mine' })).status).toBe(404);
  expect((await other.post('/depots', { name: 'North' })).status).toBe(201);
});

it('lets a viewer read, and not change', async () => {
  await addPerson(db, 'viewer@example.com', { role: 'viewer' });
  const viewer = new Browser(app);
  await viewer.signIn('viewer@example.com');
  const { body } = await owner.post('/depots', { name: 'North' });
  expect(await names(viewer)).toEqual(['North']);
  const refused = { status: 403, body: { error: { code: 'ROLE_NOT_ALLOWED' } } };
  expect(await viewer.post('/depots', { name: 'New' })).toMatchObject(refused);
  expect(await viewer.patch(`/depots/${body.id}`, { name: 'New' })).toMatchObject(refused);
});
