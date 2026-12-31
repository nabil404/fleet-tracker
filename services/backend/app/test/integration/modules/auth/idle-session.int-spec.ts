import type { INestApplication } from '@nestjs/common';
import { session } from '@/db/schema';
import { testConfig } from '@test/utils/config';
import { resetDb, testDb } from '@test/utils/database';
import { addPerson, Browser, PASSWORD } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const EMAIL = 'ana@example.com';
const db = testDb();
let app: INestApplication;
let browser: Browser;

beforeAll(async () => {
  app = await startApi(testConfig);
});
beforeEach(async () => {
  await resetDb(db);
  await addPerson(db, EMAIL);
  browser = new Browser(app);
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const expiresIn = (minutes: number) =>
  db.update(session).set({ expiresAt: new Date(Date.now() + minutes * 60_000) });
const minutesLeft = async () => {
  const [{ expiresAt }] = await db.select().from(session);
  return (expiresAt.getTime() - Date.now()) / 60_000;
};

it('stays open for 30 minutes after activity', async () => {
  await browser.signIn(EMAIL, PASSWORD, false);
  await expiresIn(5);
  expect((await browser.post('/session/activity')).status).toBe(204);
  expect(await minutesLeft()).toBeCloseTo(30, 0);
});

it('does not count other requests as activity', async () => {
  await browser.signIn(EMAIL, PASSWORD, false);
  await expiresIn(5);
  await browser.get('/me');
  await browser.get('/auth/get-session');
  expect(await minutesLeft()).toBeCloseTo(5, 0);
});

it('cannot be reopened once it has ended', async () => {
  await browser.signIn(EMAIL, PASSWORD, false);
  await expiresIn(-1);
  const { status, body } = await browser.post('/session/activity');
  expect(status).toBe(401);
  expect(body.error.code).toBe('AUTH_UNAUTHENTICATED');
  expect((await browser.get('/me')).status).toBe(401);
});

it('does not shorten or extend a session that is kept', async () => {
  await browser.signIn(EMAIL);
  await expiresIn(24 * 60);
  await browser.post('/session/activity');
  expect(await minutesLeft()).toBeCloseTo(24 * 60, 0);
});
