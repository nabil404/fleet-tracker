import { verifyPassword } from 'better-auth/crypto';
import { CodedException } from '@/common/errors/coded.exception';
import type { Database } from '@/db/database';
import { currentHash } from './password-policy';
import { clearSignInAttempts, countSignInAttempt } from './sign-in-attempts';

type Person = { id: string; email: string };

/**
 * Checks the password of someone who is signed in. Wrong tries count as they do at sign-in,
 * so an open browser does not help with guessing.
 */
export async function checkCurrentPassword(
  db: Database,
  { id, email }: Person,
  password: string,
): Promise<'right' | 'wrong' | { retryAfterSeconds: number }> {
  const attempt = await countSignInAttempt(db, email);
  if (!attempt.allowed) return { retryAfterSeconds: attempt.retryAfterSeconds };
  const hash = await currentHash(db, id);
  if (!hash || !(await verifyPassword({ hash, password }))) return 'wrong';
  await clearSignInAttempts(db, email);
  return 'right';
}

/** The same, for our own routes. */
export async function requireCurrentPassword(
  db: Database,
  person: Person,
  password: string,
): Promise<void> {
  const checked = await checkCurrentPassword(db, person, password);
  if (checked === 'right') return;
  if (checked === 'wrong') {
    throw new CodedException(403, 'AUTH_WRONG_PASSWORD', 'The password is wrong');
  }
  throw new CodedException(429, 'AUTH_ACCOUNT_LOCKED', 'Too many wrong passwords', checked);
}
