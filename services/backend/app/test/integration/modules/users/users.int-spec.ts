import type { INestApplication } from '@nestjs/common';
import type { Member, User, UserList } from '@tracker/types/users';
import { eq } from 'drizzle-orm';
import type { Response } from 'supertest';
import { invitation, member, session, user } from '@/db/schema';
import { MailService } from '@/modules/mail/mail.service';
import { testConfig } from '@test/utils/config';
import { COMPANY, COMPANY_B, resetDb, testDb } from '@test/utils/database';
import { depotBody, UNKNOWN_ID } from '@test/utils/fleet';
import type { Mailbox } from '@test/utils/mailbox';
import { addPerson, Browser, PASSWORD, signedIn, type Person } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const OWNER = 'owner@example.com';
const ADMIN = 'admin@example.com';
const ANA = 'ana@example.com';
const NEW = 'new@example.com';
const db = testDb();
let app: INestApplication;
let mailbox: Mailbox;
let owner: Browser;
let admin: Browser;

beforeAll(async () => {
  app = await startApi(testConfig);
  mailbox = app.get(MailService);
});
beforeEach(async () => {
  await resetDb(db);
  mailbox.clear();
  owner = await signedIn(db, app, OWNER);
  admin = await signedIn(db, app, ADMIN, { role: 'admin' });
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const code = ({ body }: Response) => (body as { error?: { code: string } }).error?.code;
const newUser = (changes: object = {}) => ({
  email: NEW,
  name: 'Sam Okafor',
  role: 'dispatcher',
  depotIds: null,
  ...changes,
});
async function invite(changes: object = {}): Promise<User> {
  const { status, body } = await owner.post('/users', newUser(changes));
  expect(status).toBe(201);
  return body as User;
}
/** The ID that the Users page knows a member by. */
async function idOf(email: string): Promise<string> {
  const [{ id }] = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(user.email, email));
  return id;
}
async function add(email: string, person: Person = { role: 'dispatcher' }): Promise<string> {
  await addPerson(db, email, person);
  return idOf(email);
}
async function addDepot(name: string): Promise<string> {
  return ((await owner.post('/depots', depotBody({ name }))).body as { id: string }).id;
}
const list = async (query = '') => (await owner.get(`/users${query}`)).body as UserList;
const emails = async (query = '') => (await list(query)).data.map(({ email }) => email);
const get = async (id: string) => (await owner.get(`/users/${id}`)).body as User;
/** The addresses that got the mail about a change to the admins, and what it says. */
const notices = () =>
  mailbox.messages
    .filter(({ subject }) => subject.startsWith('The Fleet Admins'))
    .map(({ to, text }) => `${to}: ${text.split('\n')[0]}`)
    .sort();
const expectNotices = (text: string, to = [ADMIN, OWNER]) =>
  vi.waitFor(() => expect(notices()).toEqual(to.map((email) => `${email}: ${text}`)));

const everyChange = (browser: Browser, id: string) => [
  () => browser.patch(`/users/${id}`, { role: 'dispatcher' }),
  () => browser.post(`/users/${id}/suspend`),
  () => browser.post(`/users/${id}/restore-access`),
  () => browser.post(`/users/${id}/resend-invitation`),
  () => browser.post(`/users/${id}/send-password-reset`),
  () => browser.delete(`/users/${id}`),
];

describe('who may do what', () => {
  it.each(['manager', 'dispatcher'] as const)('refuses a %s on every route', async (role) => {
    const browser = await signedIn(db, app, ANA, { role });
    const id = await idOf(ADMIN);
    const calls = [
      () => browser.get('/users'),
      () => browser.get(`/users/${id}`),
      () => browser.post('/users', newUser()),
      ...everyChange(browser, id),
      () => browser.post(`/users/${id}/restore`),
      () => browser.post(`/users/${id}/make-owner`, { password: PASSWORD }),
    ];
    for (const call of calls) expect(code(await call())).toBe('ROLE_NOT_ALLOWED');
  });

  it('finds nobody of another company', async () => {
    const id = await add('b@example.com', { companyId: COMPANY_B, role: 'dispatcher' });
    const other = await signedIn(db, app, 'owner-b@example.com', { companyId: COMPANY_B });
    const { body: invited } = await other.post('/users', newUser());
    await db.update(member).set({ removedAt: new Date() }).where(eq(member.id, id));
    const removed = await owner.post(`/users/${id}/restore`);
    expect(removed.status).toBe(404);
    await db.update(member).set({ removedAt: null }).where(eq(member.id, id));
    for (const theirs of [id, (invited as User).id, UNKNOWN_ID]) {
      expect((await owner.get(`/users/${theirs}`)).status).toBe(404);
      for (const call of everyChange(owner, theirs)) expect((await call()).status).toBe(404);
    }
    expect((await owner.post(`/users/${id}/make-owner`, { password: PASSWORD })).status).toBe(404);
    expect(await emails()).toEqual([ADMIN, OWNER]);
  });

  it('lets only the owner touch an admin, and nobody the owner', async () => {
    const second = await add('grace@example.com', { role: 'admin' });
    const invited = (await invite({ role: 'admin' })).id;
    for (const id of [second, await idOf(OWNER), invited]) {
      const calls = [...everyChange(admin, id), () => admin.patch(`/users/${id}`, { name: 'New' })];
      for (const call of calls) expect(code(await call())).toBe('OWNER_ONLY');
    }
    const ana = await add(ANA);
    expect(code(await admin.post('/users', newUser({ role: 'admin' })))).toBe('OWNER_ONLY');
    expect(code(await admin.patch(`/users/${ana}`, { role: 'admin' }))).toBe('OWNER_ONLY');
    expect((await owner.patch(`/users/${second}`, { role: 'manager' })).status).toBe(200);
  });

  it('lets an admin change their own name and phone, but not their access', async () => {
    for (const [browser, email] of [
      [admin, ADMIN],
      [owner, OWNER],
    ] as const) {
      const id = await idOf(email);
      const details = { name: 'Dana', phoneNumber: '555-0141' };
      expect((await browser.patch(`/users/${id}`, details)).body).toMatchObject(details);
      expect((await browser.get('/me')).body.user.name).toBe('Dana');
      for (const call of [
        () => browser.patch(`/users/${id}`, { role: 'manager' }),
        () => browser.post(`/users/${id}/suspend`),
        () => browser.delete(`/users/${id}`),
      ]) {
        expect(code(await call())).toBe('OWN_ACCESS_LOCKED');
      }
    }
  });
});

describe('the list', () => {
  it('has members and open invitations by name, with tabs and filters', async () => {
    const north = await addDepot('North');
    const port = await addDepot('Port');
    await add(ANA, { role: 'manager', depotIds: [port, north] });
    const suspended = await add('omar@example.com', { role: 'dispatcher', depotIds: [port] });
    await owner.post(`/users/${suspended}/suspend`);
    const { id } = await invite({ name: 'Aaron', depotIds: [north] });
    const { id: late } = await invite({ name: 'Zoe', email: 'zoe@example.com' });
    await db
      .update(invitation)
      .set({ expiresAt: new Date(0) })
      .where(eq(invitation.id, late));

    const all = await list();
    expect(all.data.map(({ email, status }) => [email, status])).toEqual([
      [NEW, 'invited'],
      [ADMIN, 'active'],
      [ANA, 'active'],
      ['omar@example.com', 'suspended'],
      [OWNER, 'active'],
      ['zoe@example.com', 'inviteExpired'],
    ]);
    expect(all.counts).toEqual({ all: 6, active: 3, invited: 2, suspended: 1 });
    expect(all.data[0]).toEqual({
      id,
      name: 'Aaron',
      email: NEW,
      phoneNumber: null,
      role: 'dispatcher',
      depots: [{ id: north, name: 'North' }],
      status: 'invited',
      invitedBy: `Name of ${OWNER}`,
    });
    expect(all.data[2]).toMatchObject({
      depots: [
        { id: north, name: 'North' },
        { id: port, name: 'Port' },
      ],
      twoStepOn: false,
      lastActiveAt: null,
    });
    const joined = new Date((all.data[2] as Member).joinedAt).getTime();
    expect(Math.abs(Date.now() - joined)).toBeLessThan(60_000);

    expect(await emails('?show=invited')).toEqual([NEW, 'zoe@example.com']);
    expect(await emails('?show=suspended')).toEqual(['omar@example.com']);
    expect(await emails('?role=admin')).toEqual([ADMIN, OWNER]);
    expect(await emails(`?depotId=${north}`)).toEqual([NEW, ANA]);
    expect(await emails('?depotId=all')).toEqual([ADMIN, OWNER, 'zoe@example.com']);
    expect(await emails(`?depotId=${north}&depotId=${port}`)).toEqual([
      NEW,
      ANA,
      'omar@example.com',
    ]);
    expect(await emails(`?depotId=all&depotId=${port}`)).toEqual([
      ADMIN,
      ANA,
      'omar@example.com',
      OWNER,
      'zoe@example.com',
    ]);
    expect(await emails('?q=ZOE@')).toEqual(['zoe@example.com']);
    expect(await emails('?q=%25')).toEqual([]);
    const second = await list('?limit=2&page=2&show=active');
    expect(second.data.map(({ email }) => email)).toEqual([OWNER]);
    expect(second).toMatchObject({ pagination: { total: 3 }, counts: { all: 6 } });
  });

  it('shows when a person last used the app', async () => {
    const id = await add(ANA);
    const ana = new Browser(app);
    await ana.signIn(ANA);
    expect(await get(id)).toMatchObject({ lastActiveAt: null });
    await ana.post('/session/activity');
    const { lastActiveAt } = (await get(id)) as Member;
    expect(Math.abs(Date.now() - new Date(lastActiveAt!).getTime())).toBeLessThan(60_000);
    expect(await get(await idOf(ADMIN))).toMatchObject({ lastActiveAt: null });
  });
});

describe('inviting', () => {
  it('refuses an email that is here already, and names the person', async () => {
    await add(ANA);
    await invite();
    for (const email of [ANA, 'ANA@example.com', NEW]) {
      const answer = await owner.post('/users', newUser({ email }));
      expect(answer.status).toBe(409);
      expect(code(answer)).toBe('USER_EMAIL_TAKEN');
    }
    const answer = await owner.post('/users', newUser());
    expect(answer.body.error.params).toEqual({ userName: 'Sam Okafor' });
  });

  it('refuses an admin with a depot, no depot, and a depot of nobody', async () => {
    const depotIds = [await addDepot('North')];
    const invalid = async (changes: object) => {
      const { status, body } = await owner.post('/users', newUser(changes));
      return [status, Object.keys((body.error.fields as object | undefined) ?? {})];
    };
    expect(await invalid({ role: 'admin', depotIds })).toEqual([400, ['depotIds']]);
    expect(await invalid({ depotIds: [] })).toEqual([400, ['depotIds']]);
    expect(await invalid({ depotIds: undefined })).toEqual([400, ['depotIds']]);
    expect(await invalid({ role: 'owner' })).toEqual([400, ['role']]);
    expect(await invalid({ depotIds: [UNKNOWN_ID] })).toEqual([404, []]);
    expect(await db.$count(invitation)).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mailbox.messages).toEqual([]);
  });

  it('sends the same link again, which then works for another week', async () => {
    const { id } = await invite();
    const first = await mailbox.linkTo(NEW);
    await db.update(invitation).set({ expiresAt: new Date(0) });
    const preview = () => new Browser(app).get(`/invitations/${first.pathname.split('/').at(-1)}`);
    expect((await preview()).status).toBe(404);
    mailbox.clear();
    const { body } = await admin.post(`/users/${id}/resend-invitation`);
    expect(body).toMatchObject({ id, status: 'invited' });
    expect((await mailbox.linkTo(NEW)).href).toBe(first.href);
    expect((await preview()).status).toBe(200);
  });

  it('does not send an invitation again when its depot is gone', async () => {
    const north = await addDepot('North');
    const { id } = await invite({ depotIds: [north] });
    await db.update(invitation).set({ expiresAt: new Date(0) });
    expect((await owner.delete(`/depots/${north}`)).status).toBe(204);
    expect(await get(id)).toMatchObject({ depots: [{ name: 'North' }] });
    expect(code(await owner.post(`/users/${id}/resend-invitation`))).toBe('DEPOT_REMOVED');
  });
});

describe('changing', () => {
  it('gives another role and depots from the next request', async () => {
    const north = await addDepot('North');
    const id = await add(ANA);
    const ana = new Browser(app);
    await ana.signIn(ANA);
    const change = { role: 'manager', depotIds: [north, north] };
    expect((await admin.patch(`/users/${id}`, change)).body.depots).toHaveLength(1);
    expect((await ana.get('/me')).body).toMatchObject({
      role: 'manager',
      depots: [{ id: north, name: 'North' }],
    });
    // Without depots in the change they stay, except for an admin.
    await owner.patch(`/users/${id}`, { role: 'dispatcher' });
    expect(await get(id)).toMatchObject({ depots: [{ id: north }] });
    await owner.patch(`/users/${id}`, { role: 'admin' });
    expect(await get(id)).toMatchObject({ role: 'admin', depots: null });
    const limited = await owner.patch(`/users/${id}`, { depotIds: [north] });
    expect(limited.status).toBe(400);
  });

  it('never changes the email', async () => {
    const id = await add(ANA);
    expect((await owner.patch(`/users/${id}`, { email: NEW })).status).toBe(400);
    await owner.patch(`/users/${id}`, { email: NEW, name: 'Ana' });
    expect(await get(id)).toMatchObject({ name: 'Ana', email: ANA });
  });

  it('changes an invitation, and clears a phone number', async () => {
    const { id } = await invite({ phoneNumber: '555-0143' });
    const changes = { name: 'Samuel', phoneNumber: null, role: 'manager' };
    expect((await owner.patch(`/users/${id}`, changes)).body).toMatchObject(changes);
  });
});

describe('suspending', () => {
  it('signs the person out and keeps them out until it ends', async () => {
    const id = await add(ANA);
    const ana = new Browser(app);
    await ana.signIn(ANA);
    expect((await admin.post(`/users/${id}/suspend`)).body).toMatchObject({ status: 'suspended' });
    expect(code(await ana.get('/me'))).toBe('AUTH_UNAUTHENTICATED');
    expect((await ana.signIn(ANA)).status).toBe(200);
    for (const path of ['/me', '/vehicles', '/depots']) {
      expect(code(await ana.get(path))).toBe('NO_ACTIVE_COMPANY');
    }
    await admin.post(`/users/${id}/restore-access`);
    await ana.signIn(ANA);
    expect((await ana.get('/me')).status).toBe(200);
  });

  it('leaves a session that has another company open', async () => {
    const id = await add(ANA);
    const ana = new Browser(app);
    await ana.signIn(ANA);
    await db.update(session).set({ activeOrganizationId: COMPANY_B });
    await owner.signIn(OWNER);
    await owner.post(`/users/${id}/suspend`);
    expect(code(await ana.get('/me'))).toBe('NO_ACTIVE_COMPANY');
  });

  it('is not for an invitation', async () => {
    const { id } = await invite();
    for (const action of ['suspend', 'restore-access', 'send-password-reset']) {
      expect((await owner.post(`/users/${id}/${action}`)).status).toBe(409);
    }
  });
});

describe('removing', () => {
  it('signs the person out, and Undo brings them back as they were', async () => {
    const north = await addDepot('North');
    const id = await add(ANA, { role: 'manager', depotIds: [north] });
    const before = await get(id);
    const ana = new Browser(app);
    await ana.signIn(ANA);
    expect((await admin.delete(`/users/${id}`)).status).toBe(204);
    expect(code(await ana.get('/me'))).toBe('AUTH_UNAUTHENTICATED');
    await ana.signIn(ANA);
    expect(code(await ana.get('/me'))).toBe('NO_ACTIVE_COMPANY');
    expect(await emails()).not.toContain(ANA);
    expect((await owner.get(`/users/${id}`)).status).toBe(404);
    expect((await admin.post(`/users/${id}/restore`)).body).toEqual(before);
    // Twice is the same as once.
    expect((await admin.post(`/users/${id}/restore`)).body).toEqual(before);
    await ana.signIn(ANA);
    expect((await ana.get('/me')).status).toBe(200);
  });

  it('closes the link of an invitation, and Undo opens it again', async () => {
    const { id } = await invite();
    const link = (await mailbox.linkTo(NEW)).pathname.replace('/invite/', '/invitations/');
    const status = async () => (await new Browser(app).get(link)).status;
    await admin.delete(`/users/${id}`);
    expect(await status()).toBe(404);
    expect((await admin.post(`/users/${id}/restore`)).body).toMatchObject({ status: 'invited' });
    expect(await status()).toBe(200);
  });

  it('cannot be undone once the email is invited again or the depot is gone', async () => {
    const north = await addDepot('North');
    const id = await add(ANA, { role: 'manager', depotIds: [north] });
    await owner.delete(`/users/${id}`);
    await owner.delete(`/depots/${north}`);
    expect(code(await owner.post(`/users/${id}/restore`))).toBe('DEPOT_REMOVED');
    await invite({ email: ANA });
    expect(code(await owner.post(`/users/${id}/restore`))).toBe('USER_EMAIL_TAKEN');
  });

  it('needs the owner to bring back an admin', async () => {
    const id = await add(ANA, { role: 'admin' });
    await owner.delete(`/users/${id}`);
    expect(code(await admin.post(`/users/${id}/restore`))).toBe('OWNER_ONLY');
    expect((await owner.post(`/users/${id}/restore`)).status).toBe(200);
  });
});

it('sends a link for a new password', async () => {
  const id = await add(ANA);
  expect((await admin.post(`/users/${id}/send-password-reset`)).status).toBe(204);
  expect((await mailbox.linkTo(ANA)).pathname).toContain('/reset-password/');
});

describe('the mail to the admins', () => {
  const ana = `Name of ${ANA}`;
  const by = `Name of ${OWNER}`;
  it.each<[string, Person['role'], (id: string) => Promise<unknown>, string]>([
    [
      'made',
      'manager',
      (id) => owner.patch(`/users/${id}`, { role: 'admin' }),
      `${by} made ${ana} a Fleet Admin.`,
    ],
    [
      'removed',
      'admin',
      (id) => owner.delete(`/users/${id}`),
      `${by} removed ${ana}, a Fleet Admin.`,
    ],
  ])('says that an admin was %s', async (_, role, change, text) => {
    const id = await add(ANA, { role });
    await change(id);
    await expectNotices(text, role === 'admin' ? [ADMIN, OWNER] : [ADMIN, ANA, OWNER]);
  });

  it('says that an admin was invited, suspended or is no longer one', async () => {
    await invite({ role: 'admin' });
    await expectNotices(`${by} invited Sam Okafor as a Fleet Admin.`);
    mailbox.clear();
    const id = await add(ANA, { role: 'admin' });
    await owner.post(`/users/${id}/suspend`);
    await expectNotices(`${by} suspended ${ana}, a Fleet Admin.`);
    mailbox.clear();
    await owner.patch(`/users/${id}`, { role: 'manager' });
    await expectNotices(
      `${by} changed the role of ${ana} from Fleet Admin to Transportation Manager.`,
    );
  });

  it('is not sent for anyone else', async () => {
    const id = await add(ANA);
    await owner.patch(`/users/${id}`, { role: 'manager', name: 'Ana' });
    await owner.post(`/users/${id}/suspend`);
    await owner.delete(`/users/${id}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(notices()).toEqual([]);
  });
});

describe('a new owner', () => {
  const give = (id: string, password = PASSWORD) =>
    owner.post(`/users/${id}/make-owner`, { password });
  const owners = async () =>
    (await db.select().from(member).where(eq(member.role, 'owner'))).map(({ id }) => id);

  it('takes over, and the old one stays an admin', async () => {
    const id = await idOf(ADMIN);
    expect((await give(id)).body).toMatchObject({ id, role: 'owner' });
    expect((await owner.get('/me')).body.role).toBe('admin');
    expect((await admin.get('/me')).body.role).toBe('owner');
    await expectNotices(`Name of ${OWNER} made Name of ${ADMIN} the Owner.`);
    expect(code(await give(id))).toBe('ROLE_NOT_ALLOWED');
  });

  it('must be another active admin', async () => {
    const before = await owners();
    const suspended = await add('grace@example.com', { role: 'admin' });
    await owner.post(`/users/${suspended}/suspend`);
    for (const id of [await add(ANA), suspended, (await invite({ role: 'admin' })).id]) {
      expect((await give(id)).status).toBe(409);
    }
    expect(code(await give(await idOf(OWNER)))).toBe('OWN_ACCESS_LOCKED');
    expect(await owners()).toEqual(before);
  });

  it('needs the right password, with the same limit as sign-in', async () => {
    const id = await idOf(ADMIN);
    for (let tries = 0; tries < 5; tries++) {
      expect(code(await give(id, 'wrong-password-1!'))).toBe('AUTH_WRONG_PASSWORD');
    }
    expect(code(await give(id))).toBe('AUTH_ACCOUNT_LOCKED');
    expect(code(await new Browser(app).signIn(OWNER))).toBe('AUTH_ACCOUNT_LOCKED');
    expect((await owner.get('/me')).body.role).toBe('owner');
  });

  it('is one person when two are chosen at once', async () => {
    const ids = [await idOf(ADMIN), await add(ANA, { role: 'admin' })];
    const answers = await Promise.all(ids.map((id) => give(id)));
    const statuses = answers.map(({ status }) => status);
    expect(statuses).toHaveLength(2);
    expect(statuses).toEqual(expect.arrayContaining([200, 403]));
    expect(await owners()).toHaveLength(1);
  });
});

it('keeps the two companies of one person apart', async () => {
  await add(ANA);
  const other = await signedIn(db, app, 'owner-b@example.com', { companyId: COMPANY_B });
  const answer = await other.post('/users', newUser({ email: ANA }));
  // Being in another company is not a reason to refuse, and is not shown.
  expect(answer.status).toBe(201);
  expect(answer.body).toMatchObject({ name: 'Sam Okafor' });
  const [{ companyId }] = await db.select({ companyId: member.organizationId }).from(member);
  expect(companyId).toBe(COMPANY);
});
