import { eq } from 'drizzle-orm';
import type { Database } from '@/db/database';
import { verification } from '@/db/schema';
import type { Transaction } from '@/db/with-company';

/**
 * Every device asks for the two-step code again. This also ends open reset links and unfinished
 * two-step sign-ins: Better Auth stores them in the same way, and hashes what tells them apart.
 */
export async function forgetTrustedDevices(
  db: Database | Transaction,
  userId: string,
): Promise<void> {
  await db.delete(verification).where(eq(verification.value, userId));
}
