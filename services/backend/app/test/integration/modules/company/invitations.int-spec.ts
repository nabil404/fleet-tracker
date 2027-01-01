import type { INestApplication } from '@nestjs/common';
import type { InvitedRole } from '@tracker/types/company';
import { eq } from 'drizzle-orm';
import { invitation, member, user } from '@/db/schema';
import { inviteTeammate } from '@/modules/company/invite-teammate';
import { setRole } from '@/modules/company/set-role';
import { createInvitationToken } from '@/modules/company/invitation-token';
import { MailService } from '@/modules/mail/mail.service';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, resetDb, seedDriver, testDb } from '@test/utils/database';
import type { Mailbox } from '@test/utils/mailbox';
import { addPerson, Browser, signedIn } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const OWNER = 'owner@example.com';
const EMAIL = 'ana@example.com';
const NEW_PERSON = { name: 'Ana', password: 'chosen-password-1!', acceptTerms: true };
const db = testDb();
let app: INestApplication;
let mailbox: Mailbox;
let owner: Browser;

beforeAll(async () => {
  app = await startApi(testConfig);
  mailbox = app.get(MailService);
});
beforeEach(async () => {
  await resetDb(db);
  mailbox.clear();
  await addPerson(db, OWNER);
  owner = new Browser(app);
  await owner.signIn(OWNER);
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const invite = (email = EMAIL, changes: Partial<Parameters<typeof inviteTeammate>[1]> = {}) =>
  inviteTeammate(
    { db, mailer: mailbox, settings: testConfig.auth },
    { slug: COMPANY, email, role: 'dispatcher', ...changes },
  );
/** The ID of the invitation that can be accepted now. */
async function openId(): Promise<string> {
  const [{ id }] = await db.select().from(invitation).where(eq(invitation.status, 'pending'));
  return id;
}

async function tokenFor(email = EMAIL): Promise<string> {
  const link = await mailbox.linkTo(email);
  expect(link.origin).toBe(testConfig.auth.appUrl);
  return link.pathname.replace('/invite/', '');
}
const accept = (token: string, body: object = NEW_PERSON, browser = new Browser(app)) =>
  browser.post(`/invitations/${token}/accept`, body);
const expectNotValid = async (token: string) => {
  const responses = [await new Browser(app).get(`/invitations/${token}`), await accept(token)];
  for (const { status, body } of responses) {
    expect(status).toBe(404);
    expect(body.error.code).toBe('INVITATION_NOT_VALID');
  }
};

it('brings a new person into the company, signed in', async () => {
  expect(await invite()).toBe('sent');
  const token = await tokenFor();
  const ana = new Browser(app);
  expect((await ana.get(`/invitations/${token}`)).body).toEqual({
    companyName: `Name of ${COMPANY}`,
    inviterName: `Name of ${OWNER}`,
    email: EMAIL,
    role: 'dispatcher',
    hasAccount: false,
  });
  expect((await accept(token, NEW_PERSON, ana)).status).toBe(204);
  expect((await ana.get('/me')).body).toMatchObject({
    user: { name: 'Ana', email: EMAIL },
    company: { id: COMPANY },
    role: 'dispatcher',
  });
  const [person] = await db.select().from(user).where(eq(user.email, EMAIL));
  expect(person.termsAcceptedAt).toBeInstanceOf(Date);
  expect((await new Browser(app).signIn(EMAIL, NEW_PERSON.password)).status).toBe(200);
  await expectNotValid(token);
});

it('creates one account when the link is used twice at once', async () => {
  await invite();
  const token = await tokenFor();
  const answers = await Promise.all([accept(token), accept(token)]);
  expect(answers.map(({ status }) => status).filter((status) => status === 204)).toHaveLength(1);
  expect(await db.$count(member)).toBe(2);
});

it('names what is wrong with the form, and keeps the invitation open', async () => {
  await invite();
  const token = await tokenFor();
  const { status, body } = await accept(token, { name: ' ', password: 'x' });
  expect(status).toBe(400);
  expect(Object.keys(body.error.fields).sort()).toEqual(['acceptTerms', 'name']);
  const weak = await accept(token, { ...NEW_PERSON, password: 'only-letters' });
  expect(weak.body.error.fields).toMatchObject({ password: [{ code: 'MISSING_NUMBER' }] });
  expect((await accept(token)).status).toBe(204);
});

it('refuses links that are out of date, cancelled, replaced or forged', async () => {
  await invite();
  const first = await tokenFor();
  const id = await openId();
  await expectNotValid(id);
  await expectNotValid(`${id}.${'x'.repeat(43)}`);
  await expectNotValid(createInvitationToken(id, 'another-secret'));

  mailbox.clear();
  await invite(EMAIL, { role: 'manager' });
  await expectNotValid(first);

  const second = await tokenFor();
  await db.update(invitation).set({ expiresAt: new Date(Date.now() - 1000) });
  await expectNotValid(second);

  mailbox.clear();
  await invite();
  await db.update(invitation).set({ status: 'canceled' });
  await expectNotValid(await tokenFor());
});

describe('for an email that has an account', () => {
  beforeEach(async () => {
    await addPerson(db, EMAIL, { companyId: COMPANY_B });
    await invite();
  });

  it('needs its owner to sign in', async () => {
    const token = await tokenFor();
    expect((await new Browser(app).get(`/invitations/${token}`)).body.hasAccount).toBe(true);
    for (const browser of [new Browser(app), owner]) {
      const { status, body } = await accept(token, NEW_PERSON, browser);
      expect(status).toBe(403);
      expect(body.error.code).toBe('INVITATION_SIGN_IN_REQUIRED');
    }
    expect((await new Browser(app).signIn(EMAIL, NEW_PERSON.password)).status).toBe(401);
  });

  it('opens the new company for them', async () => {
    const ana = new Browser(app);
    await ana.signIn(EMAIL);
    expect((await accept(await tokenFor(), {}, ana)).status).toBe(204);
    expect((await ana.get('/me')).body).toMatchObject({
      company: { id: COMPANY },
      role: 'dispatcher',
    });
  });
});

describe('inviting', () => {
  it('gives the role and the depot', async () => {
    const { depotId } = await seedDriver(db, { name: 'Karim' });
    await invite(EMAIL, { role: 'manager', depot: 'depot of karim' });
    const [{ text }] = mailbox.messages;
    expect(text).toContain('as Transportation Manager.');
    const ana = new Browser(app);
    expect((await accept(await tokenFor(), NEW_PERSON, ana)).status).toBe(204);
    expect((await ana.get('/me')).body).toMatchObject({
      role: 'manager',
      depot: { id: depotId, name: 'Depot of Karim' },
    });
  });

  it('explains why it cannot', async () => {
    await seedDriver(db, { name: 'Karim', companyId: COMPANY_B });
    expect(await invite(EMAIL, { slug: 'unknown' })).toBe('no-company');
    expect(await invite(EMAIL, { slug: COMPANY_B })).toBe('no-owner');
    expect(await invite(OWNER)).toBe('already-member');
    expect(await invite(EMAIL, { depot: 'Depot of Karim' })).toBe('no-depot');
    expect(mailbox.messages).toEqual([]);
    expect(await db.$count(invitation)).toBe(0);
  });
});

describe('changing a role', () => {
  const change = (access: { role: InvitedRole; depot?: string }, email = EMAIL, slug = COMPANY) =>
    setRole(db, { slug, email, ...access });

  it('applies from the next request', async () => {
    const ana = await signedIn(db, app, EMAIL, { role: 'dispatcher' });
    const { depotId } = await seedDriver(db, { name: 'Karim' });
    expect(await change({ role: 'manager', depot: 'Depot of Karim' })).toBe('changed');
    expect((await ana.get('/me')).body).toMatchObject({ role: 'manager', depot: { id: depotId } });
    expect(await change({ role: 'admin' })).toBe('changed');
    expect((await ana.get('/me')).body).toMatchObject({ role: 'admin', depot: null });
  });

  it('explains why it cannot', async () => {
    await addPerson(db, EMAIL, { role: 'dispatcher' });
    expect(await change({ role: 'admin' }, OWNER)).toBe('is-owner');
    expect(await change({ role: 'admin' }, 'nobody@example.com')).toBe('no-member');
    expect(await change({ role: 'admin' }, EMAIL, COMPANY_B)).toBe('no-member');
    expect(await change({ role: 'admin' }, EMAIL, 'unknown')).toBe('no-company');
    expect(await change({ role: 'manager', depot: 'Nowhere' })).toBe('no-depot');
    const roles = await db.select({ role: member.role }).from(member);
    expect(roles.map(({ role }) => role).sort()).toEqual(['dispatcher', 'owner']);
  });
});
