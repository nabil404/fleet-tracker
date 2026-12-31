import { eq, lt, sql } from 'drizzle-orm';
import type { Database } from '@/db/database';
import type { Transaction } from '@/db/with-company';
import { signInAttempts } from '@/db/schema';
import { LOCK_S } from './auth-errors';

export const MAX_TRIES = 5;
const LOCK_MS = LOCK_S * 1000;

export type Attempt =
  { allowed: true; triesLeft: number } | { allowed: false; retryAfterSeconds: number };

/**
 * Counts a try before the password is checked, so that guesses sent at the same time
 * cannot pass the limit. An email with no account counts too, so that the answers do
 * not show which addresses have one.
 */
export async function countSignInAttempt(
  db: Database,
  email: string,
  now = new Date(),
): Promise<Attempt> {
  const over = new Date(now.getTime() - LOCK_MS);
  await db.delete(signInAttempts).where(lt(signInAttempts.lastTriedAt, over));
  const [{ tries, lastTriedAt }] = await db
    .insert(signInAttempts)
    .values({ email: key(email), tries: 1, lastTriedAt: now })
    .onConflictDoUpdate({
      target: signInAttempts.email,
      set: {
        // One past the limit means locked. Trying again must not extend the lock.
        tries: sql`least(${signInAttempts.tries} + 1, ${MAX_TRIES + 1})`,
        lastTriedAt: sql`case when ${signInAttempts.tries} < ${MAX_TRIES}
          then excluded.last_tried_at else ${signInAttempts.lastTriedAt} end`,
      },
    })
    .returning();
  if (tries <= MAX_TRIES) return { allowed: true, triesLeft: MAX_TRIES - tries };
  return { allowed: false, retryAfterSeconds: secondsLeft(lastTriedAt, now) };
}

/** How many tries are left after a wrong password. */
export async function signInTriesLeft(db: Database, email: string): Promise<number> {
  const [row] = await db
    .select()
    .from(signInAttempts)
    .where(eq(signInAttempts.email, key(email)));
  return Math.max(0, MAX_TRIES - (row?.tries ?? 0));
}

export async function clearSignInAttempts(
  db: Database | Transaction,
  email: string,
): Promise<void> {
  await db.delete(signInAttempts).where(eq(signInAttempts.email, key(email)));
}

const key = (email: string) => email.toLowerCase();

const secondsLeft = (since: Date, now: Date) =>
  Math.max(1, Math.ceil((since.getTime() + LOCK_MS - now.getTime()) / 1000));
