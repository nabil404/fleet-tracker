import type { ErrorParams, FieldError } from '@tracker/types/errors';
import { PASSWORD_MIN_LENGTH, PASSWORD_RULES } from '@tracker/types/password';
import { and, desc, eq, notInArray } from 'drizzle-orm';
import type { Database } from '@/db/database';
import type { Transaction } from '@/db/with-company';
import { account, passwordHistory } from '@/db/schema';

const REMEMBERED = 10;

type Verify = (data: { hash: string; password: string }) => Promise<boolean>;

const messages = {
  MIN_LENGTH: `Must have at least ${PASSWORD_MIN_LENGTH} characters`,
  MISSING_NUMBER: 'Must have a number',
  MISSING_SYMBOL: 'Must have a symbol',
};

export const PASSWORD_REUSED: FieldError = {
  code: 'PASSWORD_REUSED',
  message: 'Used here before',
  params: {},
};

export function brokenPasswordRules(password: string): FieldError[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(password)).map(({ code }) => {
    const params: ErrorParams = code === 'MIN_LENGTH' ? { min: PASSWORD_MIN_LENGTH } : {};
    return { code, message: messages[code], params };
  });
}

export async function wasPasswordUsed(
  db: Database,
  userId: string,
  password: string,
  verify: Verify,
): Promise<boolean> {
  const earlier = await db
    .select({ hash: passwordHistory.hash })
    .from(passwordHistory)
    .where(eq(passwordHistory.userId, userId));
  const current = await currentHash(db, userId);
  const hashes = new Set([...earlier.map((row) => row.hash), ...(current ? [current] : [])]);
  for (const hash of hashes) if (await verify({ hash, password })) return true;
  return false;
}

/** Call after a password is set. Keeps the newest ones. */
export async function rememberPassword(db: Database | Transaction, userId: string): Promise<void> {
  const hash = await currentHash(db, userId);
  if (!hash) return;
  await db.insert(passwordHistory).values({ userId, hash }).onConflictDoNothing();
  const newest = db
    .select({ id: passwordHistory.id })
    .from(passwordHistory)
    .where(eq(passwordHistory.userId, userId))
    .orderBy(desc(passwordHistory.id))
    .limit(REMEMBERED);
  await db
    .delete(passwordHistory)
    .where(and(eq(passwordHistory.userId, userId), notInArray(passwordHistory.id, newest)));
}

export async function currentHash(
  db: Database | Transaction,
  userId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
  return row?.hash ?? null;
}
