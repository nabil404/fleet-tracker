import type { INestApplication } from '@nestjs/common';
import type { CompanyRole } from '@tracker/types/company';
import { eq } from 'drizzle-orm';
import { invitation, member, user } from '@/db/schema';
import { inviteTeammate } from '@/modules/company/invite-teammate';
import { createInvitationToken } from '@/modules/company/invitation-token';
import { MailService } from '@/modules/mail/mail.service';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, resetDb, testDb } from '@test/utils/database';
import type { Mailbox } from '@test/utils/mailbox';
import { addPerson, Browser } from '@test/utils/people';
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

const invite = (email = EMAIL, role: string = 'dispatcher', from = owner) =>
  from.post('/auth/organization/invite-member', { email, role });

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
  expect((await invite()).status).toBe(200);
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
  const { body } = await invite();
  const first = await tokenFor();
  // Everyone in the company can list invitation IDs.
  await expectNotValid(body.id);
  await expectNotValid(`${body.id}.${'x'.repeat(43)}`);
  await expectNotValid(createInvitationToken(body.id, 'another-secret'));

  mailbox.clear();
  await invite(EMAIL, 'viewer');
  await expectNotValid(first);

  const second = await tokenFor();
  await db.update(invitation).set({ expiresAt: new Date(Date.now() - 1000) });
  await expectNotValid(second);

  mailbox.clear();
  const { body: third } = await invite();
  await owner.post('/auth/organization/cancel-invitation', { invitationId: third.id });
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

describe('who may invite', () => {
  it.each<CompanyRole>(['dispatcher', 'viewer'])('refuses a %s', async (role) => {
    await addPerson(db, 'other@example.com', { role });
    const other = new Browser(app);
    await other.signIn('other@example.com');
    expect((await invite(EMAIL, 'viewer', other)).status).toBe(403);
    expect(await db.$count(invitation)).toBe(0);
  });

  it('refuses an owner of another company', async () => {
    const response = await owner.post('/auth/organization/invite-member', {
      email: EMAIL,
      role: 'viewer',
      organizationId: COMPANY_B,
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await db.$count(invitation)).toBe(0);
  });

  it.each(['admin', 'member', 'owner,viewer', 'boss'])('refuses the role %s', async (role) => {
    expect((await invite(EMAIL, role)).status).toBe(400);
    expect(await db.$count(invitation)).toBe(0);
  });
});

it('does not let a person change their own role', async () => {
  await addPerson(db, EMAIL, { role: 'viewer' });
  const [row] = await db.select().from(member).where(eq(member.role, 'viewer'));
  const ana = new Browser(app);
  await ana.signIn(EMAIL);
  const change = { memberId: row.id, role: 'owner' };
  expect((await ana.post('/auth/organization/update-member-role', change)).status).toBe(403);
  expect((await ana.get('/me')).body.role).toBe('viewer');
  const invalid = { memberId: row.id, role: 'admin' };
  expect((await owner.post('/auth/organization/update-member-role', invalid)).status).toBe(400);
});

describe('the command line', () => {
  const run = (slug: string, email = EMAIL) =>
    inviteTeammate(
      { db, mailer: mailbox, settings: testConfig.auth },
      { slug, email, role: 'viewer' },
    );

  it('sends the same invitation', async () => {
    expect(await run(COMPANY)).toBe('sent');
    const ana = new Browser(app);
    expect((await accept(await tokenFor(), NEW_PERSON, ana)).status).toBe(204);
    expect((await ana.get('/me')).body.role).toBe('viewer');
  });

  it('explains why it cannot', async () => {
    expect(await run('unknown')).toBe('no-company');
    expect(await run(COMPANY_B)).toBe('no-owner');
    expect(await run(COMPANY, OWNER)).toBe('already-member');
    expect(mailbox.messages).toEqual([]);
  });
});
