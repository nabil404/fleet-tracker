import type { INestApplication } from '@nestjs/common';
import { session, verification } from '@/db/schema';
import { MailService } from '@/modules/mail/mail.service';
import { testConfig } from '@test/utils/config';
import { resetDb, testDb } from '@test/utils/database';
import type { Mailbox } from '@test/utils/mailbox';
import { addPerson, Browser, PASSWORD } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const EMAIL = 'ana@example.com';
const NEW_PASSWORD = 'second-password-2!';
const db = testDb();
let app: INestApplication;
let mailbox: Mailbox;

beforeAll(async () => {
  app = await startApi(testConfig);
  mailbox = app.get(MailService);
});
beforeEach(async () => {
  await resetDb(db);
  mailbox.clear();
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const requestLink = (email = EMAIL) =>
  new Browser(app).post('/auth/request-password-reset', { email, redirectTo: '/reset-password' });

/** Follows the link in the newest mail, as a browser does, and returns the token. */
async function tokenFromMail(): Promise<string> {
  const link = await mailbox.linkTo(EMAIL);
  mailbox.clear();
  expect(link.origin).toBe(testConfig.auth.appUrl);
  const response = await fetch(`${await app.getUrl()}${link.pathname}${link.search}`, {
    redirect: 'manual',
  });
  const target = new URL(response.headers.get('location')!, testConfig.auth.appUrl);
  expect(target.pathname).toBe('/reset-password');
  return target.searchParams.get('token')!;
}

const reset = (token: string, newPassword = NEW_PASSWORD) =>
  new Browser(app).post('/auth/reset-password', { token, newPassword });

it('answers the same for an email without an account, and sends nothing', async () => {
  await addPerson(db, EMAIL);
  const known = await requestLink();
  const unknown = await requestLink('nobody@example.com');
  expect([unknown.status, unknown.body]).toEqual([known.status, known.body]);
  await mailbox.linkTo(EMAIL);
  expect(mailbox.messages.map(({ to }) => to)).toEqual([EMAIL]);
});

it('changes the password once per link and signs out every device', async () => {
  await addPerson(db, EMAIL);
  const elsewhere = new Browser(app);
  await elsewhere.signIn(EMAIL);
  await requestLink();
  const token = await tokenFromMail();

  expect((await reset(token)).status).toBe(200);
  expect((await elsewhere.get('/me')).status).toBe(401);
  expect((await new Browser(app).signIn(EMAIL)).status).toBe(401);
  expect((await new Browser(app).signIn(EMAIL, NEW_PASSWORD)).status).toBe(200);

  const again = await reset(token, 'third-password-3!');
  expect(again.status).toBe(400);
  expect(again.body.error.code).toBe('AUTH_INVALID_TOKEN');
});

it('ends the other reset links when one is used', async () => {
  await addPerson(db, EMAIL);
  await requestLink();
  const first = await tokenFromMail();
  await requestLink();
  await reset(await tokenFromMail());
  expect((await reset(first, 'third-password-3!')).body.error.code).toBe('AUTH_INVALID_TOKEN');
});

it('refuses a link after 30 minutes', async () => {
  await addPerson(db, EMAIL);
  await requestLink();
  const token = await tokenFromMail();
  const [{ expiresAt }] = await db.select().from(verification);
  expect((expiresAt.getTime() - Date.now()) / 60_000).toBeCloseTo(30, 0);
  await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
  expect((await reset(token)).body.error.code).toBe('AUTH_INVALID_TOKEN');
});

it('names every rule a new password breaks, and keeps the link usable', async () => {
  await addPerson(db, EMAIL);
  await requestLink();
  const token = await tokenFromMail();
  const { status, body } = await reset(token, 'short');
  expect(status).toBe(400);
  expect(body.error.code).toBe('VALIDATION_FAILED');
  expect(body.error.fields.newPassword.map(({ code }: { code: string }) => code)).toEqual([
    'MIN_LENGTH',
    'MISSING_NUMBER',
    'MISSING_SYMBOL',
  ]);
  expect((await reset(token)).status).toBe(200);
});

it('refuses the current password and earlier ones', async () => {
  await addPerson(db, EMAIL);
  await requestLink();
  const first = await tokenFromMail();
  const reused = { newPassword: [{ code: 'PASSWORD_REUSED' }] };
  expect((await reset(first, PASSWORD)).body.error.fields).toMatchObject(reused);
  await reset(first);
  await requestLink();
  const second = await tokenFromMail();
  expect((await reset(second, NEW_PASSWORD)).body.error.fields).toMatchObject(reused);
  expect((await reset(second, 'third-password-3!')).status).toBe(200);
  await requestLink();
  const third = await tokenFromMail();
  expect((await reset(third, NEW_PASSWORD)).body.error.fields).toMatchObject(reused);
  expect((await reset(third, PASSWORD)).body.error.fields).toMatchObject(reused);
});

it('unlocks the account', async () => {
  await addPerson(db, EMAIL);
  for (let i = 0; i < 5; i++) await new Browser(app).signIn(EMAIL, 'wrong-password-1!');
  await requestLink();
  await reset(await tokenFromMail());
  expect((await new Browser(app).signIn(EMAIL, NEW_PASSWORD)).status).toBe(200);
});

it('applies the same rules when a signed-in person changes the password', async () => {
  await addPerson(db, EMAIL);
  const browser = new Browser(app);
  await browser.signIn(EMAIL);
  const change = (currentPassword: string, newPassword: string) =>
    browser.post('/auth/change-password', {
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });

  expect((await change(PASSWORD, 'weak')).body.error.code).toBe('VALIDATION_FAILED');
  expect((await change('wrong-password-1!', NEW_PASSWORD)).body.error.code).toBe(
    'AUTH_WRONG_PASSWORD',
  );
  expect((await change(PASSWORD, NEW_PASSWORD)).status).toBe(200);
  expect((await change(NEW_PASSWORD, PASSWORD)).body.error.fields).toMatchObject({
    newPassword: [{ code: 'PASSWORD_REUSED' }],
  });
  expect(await db.$count(session)).toBe(1);
});
