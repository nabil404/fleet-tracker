import { sql } from 'drizzle-orm';
import type { Database } from './database';
import { withCompany, type Transaction } from './with-company';

/**
 * Use for every change to vehicles, drivers, trackers and who or what is on a vehicle. A
 * company's changes run one after another, so what `work` has checked stays true until it
 * ends, and two changes never wait for each other's rows. Reports from trackers do not wait.
 */
export const changeFleet = <T>(
  db: Database,
  companyId: string,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> =>
  withCompany(db, companyId, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${companyId}, 0))`);
    return work(tx);
  });

/** The time now, not when the transaction began: later than every change made before. */
export async function currentTime(tx: Transaction): Promise<Date> {
  const { rows } = await tx.execute<{ ms: number }>(
    sql`select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as ms`,
  );
  return new Date(rows[0].ms);
}
