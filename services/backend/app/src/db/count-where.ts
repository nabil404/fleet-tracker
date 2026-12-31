import { sql, type SQL } from 'drizzle-orm';

/** Counts the rows of a query that also match a condition, such as one tab of a list. */
export const countWhere = (condition: SQL | undefined) =>
  sql<number>`count(*) filter (where ${condition ?? sql`true`})`.mapWith(Number);
