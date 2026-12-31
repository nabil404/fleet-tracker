import type { ExpiryStatus } from '@tracker/types/drivers';
import { sql, type AnyColumn } from 'drizzle-orm';

const SOON_DAYS = 30;

/** The date where the company works. The database's own day starts at midnight UTC. */
const today = (timeZone: string) => sql`(now() at time zone ${timeZone})::date`;

/** Null when there is no date. */
export const expiryStatus = (date: AnyColumn, timeZone: string) =>
  sql<ExpiryStatus | null>`case
    when ${date} < ${today(timeZone)} then 'expired'
    when ${date} <= ${today(timeZone)} + ${SOON_DAYS}::int then 'expiring'
    when ${date} is not null then 'valid' end`;

/** Whether it expires within 30 days, or has expired. */
export const expiresSoon = (date: AnyColumn, timeZone: string) =>
  sql`${date} <= ${today(timeZone)} + ${SOON_DAYS}::int`;

/** When today began. */
export const startOfToday = (timeZone: string) =>
  sql`(${today(timeZone)}::timestamp at time zone ${timeZone})`;
