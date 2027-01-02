import type { INestApplication } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { member, session } from '@/db/schema';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, resetDb, seedDriver, testDb } from '@test/utils/database';
import { addMember, addPerson, Browser, PASSWORD, signedIn } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const EMAIL = 'ana@example.com';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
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

const minutesLeft = async () => {
  const [{ expiresAt }] = await db.select().from(session);
  return (expiresAt.getTime() - Date.now()) / MINUTE;
};

describe('GET /api/v1/me', () => {
  it('needs a session', async () => {
    const { status, body } = await new Browser(app).get('/me');
    expect(status).toBe(401);
    expect(body.error.code).toBe('AUTH_UNAUTHENTICATED');
  });

  it('describes the person, their company and role', async () => {
    const id = await addPerson(db, EMAIL, { role: 'dispatcher' });
    const browser = new Browser(app);
    expect((await browser.signIn(EMAIL)).status).toBe(200);
    expect((await browser.get('/me')).body).toEqual({
      user: { id, name: `Name of ${EMAIL}`, email: EMAIL, phoneNumber: null, photoUrl: null },
      company: { id: COMPANY, name: `Name of ${COMPANY}` },
      role: 'dispatcher',
      depots: null,
    });
  });

  it('names the only depots the person may change', async () => {
    const { depotId: second } = await seedDriver(db, { name: 'Rahim' });
    const { depotId: first } = await seedDriver(db, { name: 'Karim' });
    await seedDriver(db, { name: 'Salma' });
    await addPerson(db, EMAIL, { role: 'manager', depotIds: [second, first] });
    const browser = new Browser(app);
    await browser.signIn(EMAIL);
    expect((await browser.get('/me')).body).toMatchObject({
      role: 'manager',
      depots: [
        { id: first, name: 'Depot of Karim' },
        { id: second, name: 'Depot of Rahim' },
      ],
    });
  });

  it('refuses a person who was removed from the company while signed in', async () => {
    const userId = await addPerson(db, EMAIL);
    const browser = new Browser(app);
    await browser.signIn(EMAIL);
    await db.delete(member).where(eq(member.userId, userId));
    const { status, body } = await browser.get('/me');
    expect(status).toBe(403);
    expect(body.error.code).toBe('NO_ACTIVE_COMPANY');
  });

  it.each(['suspendedAt', 'removedAt'])(
    'opens another company for a person with %s in the first one',
    async (left) => {
      const userId = await addPerson(db, EMAIL, { companyId: null });
      const createdAt = new Date('2026-01-01');
      await addMember(db, userId, COMPANY, 'dispatcher', { createdAt });
      await db.update(member).set({ [left]: new Date() });
      await addMember(db, userId, COMPANY_B, 'dispatcher');
      const browser = new Browser(app);
      await browser.signIn(EMAIL);
      expect((await browser.get('/me')).body.company.id).toBe(COMPANY_B);
    },
  );

  it('opens the company a person joined first', async () => {
    const userId = await addPerson(db, EMAIL, { companyId: null });
    await addMember(db, userId, COMPANY, 'owner', { createdAt: new Date('2026-02-01') });
    await addMember(db, userId, COMPANY_B, 'owner', { createdAt: new Date('2026-01-01') });
    const browser = new Browser(app);
    await browser.signIn(EMAIL);
    expect((await browser.get('/me')).body.company.id).toBe(COMPANY_B);
  });

  it('does not let a person write their own session', async () => {
    await addPerson(db, EMAIL);
    const browser = new Browser(app);
    await browser.signIn(EMAIL, PASSWORD, false);
    await browser.post('/auth/update-session', {
      activeOrganizationId: COMPANY_B,
      idleTimeout: false,
      expiresAt: '2099-01-01T00:00:00Z',
    });
    expect((await browser.get('/me')).body.company?.id).not.toBe(COMPANY_B);
    const [row] = await db.select().from(session);
    expect(row.idleTimeout).toBe(true);
    expect(row.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 30 * MINUTE);
  });

  it('does not open a company the person is not in', async () => {
    await addPerson(db, EMAIL);
    const browser = new Browser(app);
    await browser.signIn(EMAIL);
    const { status } = await browser.post('/auth/organization/set-active', {
      organizationId: COMPANY_B,
    });
    expect(status).toBeGreaterThanOrEqual(400);
    expect((await browser.get('/me')).body.company?.id).not.toBe(COMPANY_B);
  });
});

describe('sign-in', () => {
  it('lasts 30 days, or 30 minutes without "Keep me signed in"', async () => {
    await addPerson(db, EMAIL);
    await new Browser(app).signIn(EMAIL);
    expect(await minutesLeft()).toBeCloseTo((30 * DAY) / MINUTE, 0);
    await db.delete(session);
    await new Browser(app).signIn(EMAIL, PASSWORD, false);
    expect(await minutesLeft()).toBeCloseTo(30, 0);
  });

  it('ends after signing out', async () => {
    await addPerson(db, EMAIL);
    const browser = new Browser(app);
    await browser.signIn(EMAIL);
    const { cookie } = browser;
    await browser.post('/auth/sign-out');
    expect(await db.$count(session)).toBe(0);
    expect(cookie).not.toBe('');
    expect((await browser.get('/me')).status).toBe(401);
  });

  it('refuses a page from another origin', async () => {
    await addPerson(db, EMAIL);
    const response = await fetch(`${await app.getUrl()}/api/v1/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
    expect(response.status).toBe(403);
    expect(await db.$count(session)).toBe(0);
  });

  it.each(['/auth/sign-out', '/auth/request-password-reset'])(
    'refuses %s from another origin for a signed-in person',
    async (path) => {
      await addPerson(db, EMAIL);
      const browser = new Browser(app);
      await browser.signIn(EMAIL);
      const response = await fetch(`${await app.getUrl()}/api/v1${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
          Cookie: browser.cookie,
        },
        body: JSON.stringify({ email: EMAIL }),
      });
      expect(response.status).toBe(403);
      expect(await db.$count(session)).toBe(1);
    },
  );

  it.each([
    '/sign-up/email',
    '/organization/create',
    '/organization/delete',
    '/organization/invite-member',
    '/organization/cancel-invitation',
    '/organization/update-member-role',
    '/organization/remove-member',
    '/organization/leave',
    '/organization/update',
    '/organization/set-active',
    '/change-password',
    '/update-user',
    '/revoke-session',
    '/revoke-sessions',
    '/revoke-other-sessions',
    '/two-factor/get-totp-uri',
    '/two-factor/generate-backup-codes',
  ])('keeps %s closed', async (path) => {
    await addPerson(db, EMAIL);
    const browser = new Browser(app);
    await browser.signIn(EMAIL);
    const { status } = await browser.post(`/auth${path}`, {
      email: 'new@example.com',
      password: PASSWORD,
      name: 'New',
      slug: 'new',
      organizationId: COMPANY,
    });
    expect(status).toBe(404);
  });
});

it.each([
  'list',
  'list-members',
  'list-invitations',
  'get-organization',
  'get-full-organization',
  'get-active-member',
  'get-active-member-role',
])('shows nobody the other people through %s', async (path) => {
  await addPerson(db, EMAIL);
  const browser = new Browser(app);
  await browser.signIn(EMAIL);
  expect((await browser.get(`/auth/organization/${path}`)).status).toBe(404);
});

it('does not list sessions with their tokens', async () => {
  const ana = await signedIn(db, app, EMAIL);
  expect((await ana.get('/auth/list-sessions')).status).toBe(404);
});

describe('lockout', () => {
  const wrong = (email = EMAIL) => new Browser(app).signIn(email, 'wrong-password-1!');
  const minutesPass = (minutes: number) =>
    db.execute(
      sql`update sign_in_attempts set last_tried_at = last_tried_at - make_interval(mins => ${minutes})`,
    );

  it.each([
    ['an account', EMAIL],
    ['an email without an account', 'nobody@example.com'],
  ])('counts down and then locks %s', async (_, email) => {
    await addPerson(db, EMAIL);
    for (const triesLeft of [4, 3, 2, 1]) {
      const { status, body } = await wrong(email);
      expect(status).toBe(401);
      expect(body.error).toMatchObject({
        code: 'AUTH_INVALID_CREDENTIALS',
        params: { triesLeft },
      });
    }
    for (const expected of [401, 429]) {
      const { status, body } = await wrong(email);
      expect(status).toBe(expected);
      expect(body.error.code).toBe('AUTH_ACCOUNT_LOCKED');
      expect(body.error.params.retryAfterSeconds).toBeGreaterThan(14 * 60);
      expect(body.error.params.retryAfterSeconds).toBeLessThanOrEqual(15 * 60);
    }
  });

  it('refuses the right password while locked, and accepts it 15 minutes later', async () => {
    await addPerson(db, EMAIL);
    for (let i = 0; i < 5; i++) await wrong();
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(429);
    await minutesPass(14);
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(429);
    await minutesPass(1);
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(200);
  });

  it('checks no more than 5 passwords when 12 arrive at once', async () => {
    await addPerson(db, EMAIL);
    const answers = await Promise.all(Array.from({ length: 12 }, () => wrong()));
    const refusedUnchecked = answers.filter(({ status }) => status === 429);
    expect(refusedUnchecked.length).toBeGreaterThanOrEqual(7);
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(429);
  });

  it('starts again after the right password', async () => {
    await addPerson(db, EMAIL);
    for (let i = 0; i < 4; i++) await wrong();
    expect((await new Browser(app).signIn(EMAIL)).status).toBe(200);
    expect((await wrong()).body.error.params).toEqual({ triesLeft: 4 });
  });

  it('counts one email the same in any letter case', async () => {
    await addPerson(db, EMAIL);
    await wrong();
    expect((await wrong(EMAIL.toUpperCase())).body.error.params).toEqual({ triesLeft: 3 });
  });
});
