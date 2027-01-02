import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { CompanyRole } from '@tracker/types/company';
import { hashPassword } from 'better-auth/crypto';
import request, { type Response, type Test } from 'supertest';
import type { Database } from '@/db/database';
import { account, member, user } from '@/db/schema';
import { rememberPassword } from '@/modules/auth/password-policy';
import { testConfig } from './config';
import { COMPANY } from './database';

export const PASSWORD = 'first-password-1!';

/** `companyId: null` is someone in no company. A company can have one owner. */
export type Person = { companyId?: string | null; role?: CompanyRole; depotIds?: string[] | null };

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** Adds a person who can sign in with PASSWORD. */
export async function addPerson(
  db: Database,
  email: string,
  { companyId = COMPANY, role = 'owner', depotIds = null }: Person = {},
): Promise<string> {
  const userId = randomUUID();
  await db
    .insert(user)
    .values({ id: userId, email, name: `Name of ${email}`, emailVerified: true });
  await db.insert(account).values({
    id: randomUUID(),
    userId,
    accountId: userId,
    providerId: 'credential',
    password: await hashPassword(PASSWORD),
  });
  await rememberPassword(db, userId);
  if (companyId) await addMember(db, userId, companyId, role, { depotIds });
  return userId;
}

export async function addMember(
  db: Database,
  userId: string,
  companyId: string,
  role: CompanyRole = 'owner',
  {
    depotIds = null,
    createdAt = new Date(),
  }: { depotIds?: string[] | null; createdAt?: Date } = {},
): Promise<void> {
  await db.insert(member).values({
    id: randomUUID(),
    userId,
    organizationId: companyId,
    role,
    depotIds,
    createdAt,
  });
}

/** Adds a person and signs them in. */
export async function signedIn(
  db: Database,
  app: INestApplication,
  email: string,
  person: Person = {},
): Promise<Browser> {
  await addPerson(db, email, person);
  const browser = new Browser(app);
  await browser.signIn(email);
  return browser;
}

/** One browser: it keeps its cookies and sends the web app's origin. */
export class Browser {
  private readonly jar = new Map<string, string>();

  constructor(private readonly app: INestApplication) {}

  get cookie(): string {
    return [...this.jar].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  get(path: string): Promise<Response> {
    return this.send('get', path);
  }

  post(path: string, body: object = {}): Promise<Response> {
    return this.send('post', path, body);
  }

  put(path: string, body: object = {}): Promise<Response> {
    return this.send('put', path, body);
  }

  patch(path: string, body: object = {}): Promise<Response> {
    return this.send('patch', path, body);
  }

  delete(path: string): Promise<Response> {
    return this.send('delete', path);
  }

  /** Sends one file, as a form does. */
  upload(path: string, bytes: Buffer, name = 'upload.jpg'): Promise<Response> {
    return this.receive(this.call('put', path).attach('file', bytes, name));
  }

  /** Reads a file. The body is a Buffer. */
  download(path: string): Promise<Response> {
    return this.receive(this.call('get', path).responseType('blob'));
  }

  signIn(email: string, password = PASSWORD, rememberMe = true): Promise<Response> {
    return this.post('/auth/sign-in/email', { email, password, rememberMe });
  }

  private send(method: Method, path: string, body?: object): Promise<Response> {
    return this.receive(this.call(method, path).send(body));
  }

  private call(method: Method, path: string): Test {
    const call = request(this.app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', testConfig.webOrigins[0]);
    return this.jar.size > 0 ? call.set('Cookie', this.cookie) : call;
  }

  private async receive(call: Test): Promise<Response> {
    const response = await call;
    for (const line of (response.get('Set-Cookie') ?? []) as string[]) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
      if (/max-age=0/i.test(line)) this.jar.delete(name);
      else this.jar.set(name, value);
    }
    return response;
  }
}
