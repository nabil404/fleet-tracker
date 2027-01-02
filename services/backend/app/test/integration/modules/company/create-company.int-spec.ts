import type { INestApplication } from '@nestjs/common';
import { AuthService } from '@thallesp/nestjs-better-auth';
import { member, organization } from '@/db/schema';
import type { Auth } from '@/modules/auth/auth.config';
import { createCompany } from '@/modules/company/create-company';
import { MailService } from '@/modules/mail/mail.service';
import { testConfig } from '@test/utils/config';
import { COMPANY, resetDb, seedDriver, testDb } from '@test/utils/database';
import type { Mailbox } from '@test/utils/mailbox';
import { addPerson, Browser } from '@test/utils/people';
import { startApi } from '@test/utils/start-api';

const db = testDb();
let app: INestApplication;
let mailbox: Mailbox;
let tools: { db: typeof db; auth: Auth };

beforeAll(async () => {
  app = await startApi(testConfig);
  mailbox = app.get(MailService);
  tools = { db, auth: app.get<AuthService<Auth>>(AuthService).instance };
});
beforeEach(async () => {
  await resetDb(db);
  mailbox.clear();
});
afterAll(async () => {
  await app.close();
  await db.$client.end();
});

const input = { slug: COMPANY, name: 'Acme', ownerEmail: 'Ana@example.com', ownerName: 'Ana' };

it('gives an existing company an owner, who chooses a password and signs in', async () => {
  expect(await createCompany(tools, input)).toEqual({ companyId: COMPANY, linkSent: true });
  const link = await mailbox.linkTo('ana@example.com');
  expect(mailbox.messages[0].subject).toContain('Set up');
  const token = link.pathname.split('/').at(-1);
  const browser = new Browser(app);
  const newPassword = 'second-password-2!';
  expect((await browser.post('/auth/reset-password', { token, newPassword })).status).toBe(200);
  await browser.signIn('ana@example.com', newPassword);
  expect((await browser.get('/me')).body).toMatchObject({
    user: { name: 'Ana' },
    company: { id: COMPANY, name: 'Acme' },
    role: 'owner',
  });
});

it('changes nothing twice and sends no link to an owner with a password', async () => {
  await addPerson(db, 'ana@example.com', { role: 'dispatcher' });
  const before = await db.$count(organization);
  await createCompany(tools, input);
  expect(await createCompany(tools, input)).toMatchObject({ linkSent: false });
  expect(await db.$count(organization)).toBe(before);
  expect(await db.select().from(member)).toMatchObject([{ role: 'owner' }]);
  expect(mailbox.messages).toEqual([]);
});

it('gives the new owner every depot, and access if they had lost it', async () => {
  const { depotId } = await seedDriver(db);
  await addPerson(db, 'ana@example.com', { role: 'manager', depotIds: [depotId] });
  await db.update(member).set({ suspendedAt: new Date(), removedAt: new Date() });
  await createCompany(tools, input);
  expect(await db.select().from(member)).toMatchObject([
    { role: 'owner', depotIds: null, suspendedAt: null, removedAt: null },
  ]);
});

it('refuses a second owner, and changes nothing', async () => {
  await addPerson(db, 'owner@example.com');
  expect(await createCompany(tools, input)).toBe('has-owner');
  expect(await db.$count(member)).toBe(1);
  const names = await db.select({ name: organization.name }).from(organization);
  expect(names).not.toContainEqual({ name: 'Acme' });
});
