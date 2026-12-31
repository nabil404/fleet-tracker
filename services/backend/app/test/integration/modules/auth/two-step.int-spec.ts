import type { INestApplication } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { session, twoFactor, user } from '@/db/schema';
import type { Auth } from '@/modules/auth/auth.config';
import { enableTwoStep, type TwoStepSetup } from '@/modules/auth/enable-two-step';
import { MailService } from '@/modules/mail/mail.service';
import { testConfig } from '@test/utils/config';
import { resetDb, testDb } from '@test/utils/database';
import type { Mailbox } from '@test/utils/mailbox';
import { addPerson, Browser, PASSWORD } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';
import { codeFor } from '@test/utils/totp';

const EMAIL = 'ana@example.com';
const db = testDb();
let app: INestApplication;
let auth: Auth;
let setup: TwoStepSetup;

const enable = (password = PASSWORD, readCode = (s: TwoStepSetup) => codeFor(s.totpURI)) =>
  enableTwoStep(auth, { email: EMAIL, password }, async (shown) => {
    setup = shown;
    return readCode(shown);
  });

beforeAll(async () => {
  app = await startApi(testConfig);
  auth = app.get<AuthService<Auth>>(AuthService).instance;
});
beforeEach(async () => {
  await resetDb(db);
  await addPerson(db, EMAIL);
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

/** A six-digit code that is certainly not the current one. */
const wrongCode = () =>
  String((Number(codeFor(setup.totpURI)) + 500_000) % 1_000_000).padStart(6, '0');
const verify = (browser: Browser, code = codeFor(setup.totpURI), trustDevice = false) =>
  browser.post('/auth/two-factor/verify-totp', { code, trustDevice });
const recover = (browser: Browser, code: string) =>
  browser.post('/auth/two-factor/verify-backup-code', { code });
async function passwordDone(rememberMe = true): Promise<Browser> {
  const browser = new Browser(app);
  const { body } = await browser.signIn(EMAIL, PASSWORD, rememberMe);
  expect(body.twoFactorRedirect).toBe(true);
  return browser;
}

describe('turning it on', () => {
  it('leaves nobody signed in', async () => {
    expect(await enable()).toBe('enabled');
    expect(await db.$count(session)).toBe(0);
    expect(await enable()).toBe('already-enabled');
  });

  it('needs the password', async () => {
    expect(await enable('wrong-password-1!')).toBe('wrong-password');
    expect(await db.$count(twoFactor)).toBe(0);
  });

  it('stays off after a wrong code', async () => {
    expect(await enable(PASSWORD, () => wrongCode())).toBe('wrong-code');
    expect(await db.select().from(user)).toMatchObject([{ twoFactorEnabled: false }]);
    expect(await db.$count(session)).toBe(0);
    expect((await new Browser(app).signIn(EMAIL)).body.twoFactorRedirect).toBeUndefined();
  });
});

describe('signing in with it', () => {
  beforeEach(async () => {
    expect(await enable()).toBe('enabled');
  });

  it('opens nothing until the code is right', async () => {
    const browser = await passwordDone();
    expect((await browser.get('/me')).status).toBe(401);
    const { status, body } = await verify(browser, wrongCode());
    expect(status).toBe(401);
    expect(body.error.code).toBe('AUTH_INVALID_CODE');
    expect((await browser.get('/me')).status).toBe(401);
    expect((await verify(browser)).status).toBe(200);
    expect((await browser.get('/me')).status).toBe(200);
  });

  it('needs the password first', async () => {
    const { status, body } = await verify(new Browser(app));
    expect(status).toBe(401);
    expect(body.error.code).toBe('AUTH_CODE_EXPIRED');
  });

  it('locks after 5 wrong codes, also for a new sign-in', async () => {
    const browser = await passwordDone();
    for (let i = 0; i < 5; i++) await verify(browser, wrongCode());
    const { status, body } = await verify(await passwordDone());
    expect(status).toBe(429);
    expect(body.error).toMatchObject({
      code: 'AUTH_ACCOUNT_LOCKED',
      params: { retryAfterSeconds: 900 },
    });
  });

  it('accepts a recovery code once', async () => {
    const [code] = setup.backupCodes;
    expect(code).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    const browser = await passwordDone();
    expect((await recover(browser, code)).status).toBe(200);
    expect((await browser.get('/me')).status).toBe(200);
    const again = await recover(await passwordDone(), code);
    expect(again.status).toBe(401);
    expect(again.body.error.code).toBe('AUTH_INVALID_CODE');
  });

  it('skips the code on a trusted device only', async () => {
    const browser = await passwordDone();
    await verify(browser, undefined, true);
    await browser.post('/auth/sign-out');
    expect((await browser.signIn(EMAIL)).body.twoFactorRedirect).toBeUndefined();
    expect((await browser.get('/me')).status).toBe(200);
    await passwordDone();
  });

  it('forgets trusted devices after a password reset', async () => {
    const browser = await passwordDone();
    await verify(browser, undefined, true);
    const mailbox: Mailbox = app.get(MailService);
    mailbox.clear();
    await browser.post('/auth/request-password-reset', { email: EMAIL });
    const token = (await mailbox.linkTo(EMAIL)).pathname.split('/').at(-1);
    const newPassword = 'second-password-2!';
    expect((await browser.post('/auth/reset-password', { token, newPassword })).status).toBe(200);
    expect((await browser.signIn(EMAIL, newPassword)).body.twoFactorRedirect).toBe(true);
  });

  // Trusting a device clears the cookie that marks a session as not kept.
  it('still ends after 30 idle minutes on a trusted device', async () => {
    const browser = await passwordDone(false);
    await verify(browser, undefined, true);
    await browser.get('/auth/get-session');
    await browser.get('/me');
    const [{ expiresAt, idleTimeout }] = await db.select().from(session);
    expect(idleTimeout).toBe(true);
    expect((expiresAt.getTime() - Date.now()) / 60_000).toBeCloseTo(30, 0);
  });
});
