import { sql } from 'drizzle-orm';
import type { Database } from './database';

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * Runs `work` in a transaction that can only see and change one company's rows.
 * The row-level security policies read the setting through app_current_company().
 * It lasts for the transaction only, so the next user of a pooled connection does
 * not inherit it. Queries still filter by company: the policies catch one that forgets.
 */
export async function withCompany<T>(
  db: Database,
  companyId: string,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  // Without a company every query would find nothing, which hides the mistake.
  if (!companyId) throw new Error('withCompany needs a company');
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.current_company', ${companyId}, true)`);
    return work(tx);
  });
}
