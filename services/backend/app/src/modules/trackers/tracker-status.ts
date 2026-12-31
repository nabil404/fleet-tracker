import type { TrackerStatus } from '@tracker/types/trackers';
import { sql } from 'drizzle-orm';
import { trackers } from '@/db/schema';

export const TRACKER_STATUSES = [
  'connected',
  'waiting',
  'offline',
  'faulty',
] as const satisfies TrackerStatus[];

/**
 * Worked out in the query, so that filters and counts use the same rule as the rows.
 * A parked phone reports every 5 minutes, so 15 minutes is three missed reports.
 */
export const trackerStatus = sql<TrackerStatus>`case
  when ${trackers.faulty} then 'faulty'
  when ${trackers.lastSignalAt} is null then 'waiting'
  when ${trackers.lastSignalAt} < now() - interval '15 minutes' then 'offline'
  else 'connected' end`;
