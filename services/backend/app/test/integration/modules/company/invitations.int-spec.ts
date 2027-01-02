import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { invitation, member, user } from '@/db/schema';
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

/** Returns the ID of the invitation. */
async function invite(changes: object = {}): Promise<string> {
  const person = { email: EMAIL, name: 'Ana S', role: 'dispatcher', depotIds: null, ...changes };
  const { status, body } = await owner.post('/users', person);
  expect(status).toBe(201);
  return (body as { id: string }).id;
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
  const id = await invite({ phoneNumber: '555-0143' });
  const token = await tokenFor();
  const ana = new Browser(app);
  expect((await ana.get(`/invitations/${token}`)).body).toEqual({
    companyName: `Name of ${COMPANY}`,
    inviterName: `Name of ${OWNER}`,
    name: 'Ana S',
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
  // The link to the invited user in the Users page still works.
  expect((await owner.get(`/users/${id}`)).body).toMatchObject({
    name: 'Ana',
    phoneNumber: '555-0143',
    status: 'active',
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
  const id = await invite();
  const first = await tokenFor();
  await expectNotValid(id);
  await expectNotValid(`${id}.${'x'.repeat(43)}`);
  await expectNotValid(createInvitationToken(id, 'another-secret'));

  mailbox.clear();
  await owner.delete(`/users/${id}`);
  await invite({ role: 'manager' });
  await expectNotValid(first);

  const second = await tokenFor();
  await db.update(invitation).set({ expiresAt: new Date(Date.now() - 1000) });
  await expectNotValid(second);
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

it('uses the role and depots that the invitation has now', async () => {
  const { depotId } = await seedDriver(db, { name: 'Karim' });
  const id = await invite({ role: 'manager', depotIds: [depotId] });
  await vi.waitFor(() => expect(mailbox.messages[0].text).toContain('as Transportation Manager.'));
  await owner.patch(`/users/${id}`, { role: 'dispatcher' });
  const ana = new Browser(app);
  expect((await accept(await tokenFor(), NEW_PERSON, ana)).status).toBe(204);
  expect((await ana.get('/me')).body).toMatchObject({
    role: 'dispatcher',
    depots: [{ id: depotId, name: 'Depot of Karim' }],
  });
});

it('brings back someone who was removed, as what they are invited to now', async () => {
  const ana = await signedIn(db, app, EMAIL, { role: 'admin' });
  const [{ id }] = await db.select().from(member).where(eq(member.role, 'admin'));
  await owner.delete(`/users/${id}`);
  await invite({ role: 'dispatcher' });
  await ana.signIn(EMAIL);
  expect((await ana.get('/me')).body.error.code).toBe('NO_ACTIVE_COMPANY');
  expect((await accept(await tokenFor(), {}, ana)).status).toBe(204);
  expect((await ana.get('/me')).body).toMatchObject({ role: 'dispatcher' });
  expect((await owner.get('/users')).body.counts).toMatchObject({ all: 2, active: 2, invited: 0 });
});
