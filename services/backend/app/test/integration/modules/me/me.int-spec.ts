import type { INestApplication } from '@nestjs/common';
import type { CompanyRole } from '@tracker/types/company';
import type { DeviceList } from '@tracker/types/me';
import { eq, sql } from 'drizzle-orm';
import { files, member, session, user } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { FilesService } from '@/modules/files/files.service';
import { StorageService } from '@/modules/storage/storage.service';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, executeAs, resetDb, seedDriver, testDb } from '@test/utils/database';
import { jpeg } from '@test/utils/fleet';
import { addPerson, Browser, PASSWORD, signedIn } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const EMAIL = 'ana@example.com';
const NEW_PASSWORD = 'second-password-2!';
const WRONG = 'wrong-password-1!';
const ROLES: CompanyRole[] = ['owner', 'admin', 'manager', 'dispatcher'];
const db = testDb();
let app: INestApplication;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(() => resetDb(db));
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

/** Signs in once more, in another browser. */
async function elsewhere(email = EMAIL, rememberMe = true): Promise<Browser> {
  const browser = new Browser(app);
  expect((await browser.signIn(email, PASSWORD, rememberMe)).status).toBe(200);
  return browser;
}
const sessionIds = async () =>
  (await db.select({ id: session.id }).from(session)).map(({ id }) => id);

describe('the profile', () => {
  it.each(ROLES)('can be changed by its own %s', async (role) => {
    const ana = await signedIn(db, app, EMAIL, { role });
    const { status, body } = await ana.patch('/me', {
      name: ' Ana Khan ',
      phoneNumber: '555-0140',
    });
    expect([status, body.user]).toMatchObject([200, { name: 'Ana Khan', phoneNumber: '555-0140' }]);
    expect((await ana.get('/me')).body).toEqual(body);
  });

  it('changes only what is sent, and can lose the phone number', async () => {
    const ana = await signedIn(db, app, EMAIL);
    await ana.patch('/me', { phoneNumber: '555-0140' });
    const { body: renamed } = await ana.patch('/me', { name: 'Ana' });
    expect(renamed.user).toMatchObject({ name: 'Ana', phoneNumber: '555-0140' });
    const { body: without } = await ana.patch('/me', { phoneNumber: null });
    expect(without.user).toMatchObject({ name: 'Ana', phoneNumber: null });
  });

  it('never changes the role, the depots, the email or another person', async () => {
    const { depotId } = await seedDriver(db);
    const otherId = await addPerson(db, 'other@example.com');
    const ana = await signedIn(db, app, EMAIL, { role: 'dispatcher', depotIds: [depotId] });
    const before = (await ana.get('/me')).body;
    const { status, body } = await ana.patch('/me', {
      name: 'Ana',
      id: otherId,
      role: 'admin',
      depotIds: null,
      email: 'new@example.com',
    });
    expect(status).toBe(200);
    expect(body).toEqual({ ...before, user: { ...before.user, name: 'Ana' } });
    const [other] = await db.select().from(user).where(eq(user.id, otherId));
    expect(other.name).toBe('Name of other@example.com');
  });

  it.each([
    [{}, '_root'],
    [{ role: 'admin' }, '_root'],
    [{ name: '  ' }, 'name'],
    [{ phoneNumber: 'call me' }, 'phoneNumber'],
  ])('refuses %j', async (body, field) => {
    const ana = await signedIn(db, app, EMAIL);
    const answer = await ana.patch('/me', body);
    expect(answer.status).toBe(400);
    expect(Object.keys(answer.body.error.fields)).toEqual([field]);
  });
});

describe('the photo', () => {
  const path = '/me/photo';
  const makeOld = () =>
    executeAs(db, COMPANY, sql`update files set created_at = now() - interval '61 minutes'`);

  it.each(ROLES)('can be added, replaced and removed by a %s', async (role) => {
    const ana = await signedIn(db, app, EMAIL, { role });
    const { status, body } = await ana.upload(path, await jpeg());
    expect([status, body.user.photoUrl]).toEqual([
      200,
      expect.stringMatching(/^\/api\/v1\/me\/photo\?v=[0-9a-f-]{36}$/),
    ]);
    const photo = await ana.download(path);
    expect([photo.status, photo.headers]).toMatchObject([
      200,
      {
        'content-type': 'image/webp',
        'cache-control': 'private, max-age=86400',
        'x-content-type-options': 'nosniff',
      },
    ]);
    const again = await ana.upload(path, await jpeg());
    expect(again.body.user.photoUrl).not.toBe(body.user.photoUrl);

    expect((await ana.delete(path)).status).toBe(204);
    expect((await ana.get('/me')).body.user.photoUrl).toBeNull();
    expect((await ana.get(path)).status).toBe(404);
  });

  it('is shown to nobody else', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const { body } = await ana.upload(path, await jpeg());
    const address = body.user.photoUrl.replace('/api/v1', '');
    const colleague = await signedIn(db, app, 'b@example.com', { role: 'admin' });
    const stranger = await signedIn(db, app, 'c@example.com', { companyId: COMPANY_B });
    expect((await colleague.get(address)).status).toBe(404);
    expect((await stranger.get(address)).status).toBe(404);
    expect((await new Browser(app).get(address)).status).toBe(401);
  });

  it("cannot be another company's file", async () => {
    await addPerson(db, EMAIL);
    const [file] = await withCompany(db, COMPANY_B, (tx) =>
      tx
        .insert(files)
        .values({ companyId: COMPANY_B, contentType: 'image/webp', sizeBytes: 1 })
        .returning(),
    );
    await expect(db.update(member).set({ photoFileId: file.id })).rejects.toMatchObject({
      cause: { code: '23503' },
    });
  });

  it('is kept by the cleanup, which deletes the one it replaced', async () => {
    const ana = await signedIn(db, app, EMAIL);
    await ana.upload(path, await jpeg());
    await ana.upload(path, await jpeg());
    await makeOld();
    const cleanup = new FilesService(db, new StorageService(testConfig));
    expect(await cleanup.removeUnused()).toBe(1);
    expect((await ana.get(path)).status).toBe(200);
  });
});

describe('the password', () => {
  const change = (browser: Browser, currentPassword: string, newPassword = NEW_PASSWORD) =>
    browser.put('/me/password', { currentPassword, newPassword });

  it('changes, and signs out every other device', async () => {
    const ana = await signedIn(db, app, EMAIL, { role: 'dispatcher' });
    const other = await elsewhere();
    const before = (await ana.get('/me/security')).body;
    expect((await change(ana, PASSWORD)).status).toBe(204);

    expect((await ana.get('/me')).status).toBe(200);
    expect((await other.get('/me')).status).toBe(401);
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(401);
    expect((await new Browser(app).signIn(EMAIL, NEW_PASSWORD)).status).toBe(200);
    const after = (await ana.get('/me/security')).body;
    expect(Date.parse(after.passwordChangedAt)).toBeGreaterThan(
      Date.parse(before.passwordChangedAt),
    );
  });

  it('leaves other people signed in', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const other = await signedIn(db, app, 'other@example.com', { role: 'admin' });
    await change(ana, PASSWORD);
    expect((await other.get('/me')).status).toBe(200);
  });

  it('keeps a 30-minute session a 30-minute one', async () => {
    await addPerson(db, EMAIL);
    const ana = await elsewhere(EMAIL, false);
    expect((await change(ana, PASSWORD)).status).toBe(204);
    const [row] = await db.select().from(session);
    expect(row.idleTimeout).toBe(true);
    expect((row.expiresAt.getTime() - Date.now()) / 60_000).toBeCloseTo(30, 0);
  });

  it('names every rule that the new one breaks', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const { status, body } = await change(ana, PASSWORD, 'short');
    expect(status).toBe(400);
    expect(body.error.fields.newPassword.map(({ code }: { code: string }) => code)).toEqual([
      'MIN_LENGTH',
      'MISSING_NUMBER',
      'MISSING_SYMBOL',
    ]);
  });

  it('refuses one used before, but only tells someone who knows the current one', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const reused = { newPassword: [{ code: 'PASSWORD_REUSED' }] };
    expect((await change(ana, PASSWORD, PASSWORD)).body.error.fields).toMatchObject(reused);
    await change(ana, PASSWORD);
    expect((await change(ana, NEW_PASSWORD, PASSWORD)).body.error.fields).toMatchObject(reused);
    const guessing = await change(ana, WRONG, PASSWORD);
    expect([guessing.status, guessing.body.error.code]).toEqual([403, 'AUTH_WRONG_PASSWORD']);
  });

  it('counts wrong tries with those at sign-in, and then locks', async () => {
    const ana = await signedIn(db, app, EMAIL);
    for (let i = 0; i < 3; i++) expect((await change(ana, WRONG)).status).toBe(403);
    for (let i = 0; i < 2; i++) await new Browser(app).signIn(EMAIL, WRONG);
    const { status, body } = await change(ana, PASSWORD);
    expect([status, body.error.code]).toEqual([429, 'AUTH_ACCOUNT_LOCKED']);
    expect(body.error.params.retryAfterSeconds).toBeGreaterThan(14 * 60);
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(429);
  });
});

describe('devices', () => {
  const list = async (browser: Browser, query = ''): Promise<DeviceList> =>
    (await browser.get(`/me/devices${query}`)).body;

  it('lists where the person is signed in, this device first', async () => {
    await addPerson(db, EMAIL);
    await elsewhere();
    const ana = await elsewhere();
    await elsewhere();
    await signedIn(db, app, 'other@example.com', { role: 'admin' });
    await db
      .update(session)
      .set({ userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Safari/537.36' });
    const { data, pagination } = await list(ana);
    expect(pagination).toEqual({ page: 1, limit: 20, total: 3 });
    expect(data.map(({ current }) => current)).toEqual([true, false, false]);
    expect(data[0]).toEqual({
      id: expect.any(String),
      browser: 'Chrome',
      system: 'Windows',
      lastActiveAt: expect.any(String),
      current: true,
    });
  });

  it('shows no session token or IP address', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const [{ token }] = await db.update(session).set({ ipAddress: '203.0.113.7' }).returning();
    const text = JSON.stringify(await list(ana));
    expect(text).not.toContain(token);
    expect(text).not.toContain('203.0.113.7');
  });

  it('leaves out sessions that have ended, and comes in pages', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const [current] = await sessionIds();
    await elsewhere();
    await elsewhere();
    const ended = (await sessionIds()).find((id) => id !== current)!;
    await db
      .update(session)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(session.id, ended));
    const { data, pagination } = await list(ana, '?limit=1&page=2');
    expect(pagination).toEqual({ page: 2, limit: 1, total: 2 });
    expect(data).toMatchObject([{ current: false }]);
  });

  it('says when a device was last used, also one that stays signed in', async () => {
    const ana = await signedIn(db, app, EMAIL);
    await db.update(session).set({ updatedAt: new Date('2027-01-01T00:00:00Z') });
    expect((await list(ana)).data[0].lastActiveAt).toBe('2027-01-01T00:00:00.000Z');
    await ana.post('/session/activity');
    expect(Date.parse((await list(ana)).data[0].lastActiveAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  it('signs out one, or all the others', async () => {
    const ana = await signedIn(db, app, EMAIL);
    const phone = await elsewhere();
    const [, { id }] = (await list(ana)).data;
    expect((await ana.delete(`/me/devices/${id}`)).status).toBe(204);
    expect((await phone.get('/me')).status).toBe(401);
    expect((await ana.delete(`/me/devices/${id}`)).status).toBe(404);

    const others = [await elsewhere(), await elsewhere()];
    const colleague = await signedIn(db, app, 'other@example.com', { role: 'admin' });
    expect((await ana.delete('/me/devices')).status).toBe(204);
    for (const other of others) expect((await other.get('/me')).status).toBe(401);
    expect((await colleague.get('/me')).status).toBe(200);
    expect((await list(ana)).pagination.total).toBe(1);
  });

  it("refuses this device, and finds nobody else's", async () => {
    const ana = await signedIn(db, app, EMAIL);
    const [{ id: own }] = (await list(ana)).data;
    const other = await signedIn(db, app, 'other@example.com', { role: 'admin' });
    const [{ id: theirs }] = (await list(other)).data;
    expect((await ana.delete(`/me/devices/${own}`)).status).toBe(409);
    expect((await ana.delete(`/me/devices/${theirs}`)).status).toBe(404);
    expect((await ana.delete('/me/devices/not-an-id')).status).toBe(400);
    expect((await other.get('/me')).status).toBe(200);
  });
});

it.each([
  ['get', '/me/security'],
  ['get', '/me/devices'],
  ['delete', '/me/devices'],
  ['patch', '/me'],
  ['put', '/me/password'],
  ['delete', '/me/photo'],
] as const)('needs a session for %s %s', async (method, path) => {
  expect((await new Browser(app)[method](path)).status).toBe(401);
});
