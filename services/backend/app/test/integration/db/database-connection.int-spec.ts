import { sql } from 'drizzle-orm';
import { testDb } from '@test/utils/database.js';

it('survives losing the connection in the middle of a transaction', async () => {
  const db = testDb();
  const other = testDb();
  try {
    const interrupted = db.transaction(async (tx) => {
      const { rows } = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
      await other.execute(sql`select pg_terminate_backend(${rows[0].pid})`);
      await tx.execute(sql`select 1`);
    });
    await expect(interrupted).rejects.toThrow();
    expect((await db.execute(sql`select 1 as ok`)).rows).toEqual([{ ok: 1 }]);
  } finally {
    await Promise.all([db.$client.end(), other.$client.end()]);
  }
});
