import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  geometry,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });

/** Which system a report came through. Add a value together with its adapter. */
export const sourceName = pgEnum('source_name', ['traccar']);

export const trackerKind = pgEnum('tracker_kind', ['phone', 'vehicle_tracker', 'simulator']);

export const vehicles = pgTable('vehicles', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: text('company_id').notNull(),
  name: text('name').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const trackers = pgTable('trackers', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: text('company_id').notNull(),
  uniqueId: text('unique_id').notNull().unique(),
  name: text('name').notNull(),
  kind: trackerKind('kind').notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
});

// A constraint in the migrations stops one tracker having overlapping assignments.
export const trackerAssignments = pgTable('tracker_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: text('company_id').notNull(),
  trackerId: uuid('tracker_id')
    .notNull()
    .references(() => trackers.id),
  vehicleId: uuid('vehicle_id')
    .notNull()
    .references(() => vehicles.id),
  startsAt: time('starts_at').notNull(),
  endsAt: time('ends_at'),
});

/** Every report from every tracker, with or without a location. */
export const telemetry = pgTable(
  'telemetry',
  {
    id: bigint('id', { mode: 'bigint' }).primaryKey().generatedAlwaysAsIdentity(),
    companyId: text('company_id').notNull(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id),
    trackerId: uuid('tracker_id')
      .notNull()
      .references(() => trackers.id),
    source: sourceName('source').notNull(),
    // GPS time, or the device's own time when there is no location.
    recordedAt: time('recorded_at').notNull(),
    receivedAt: time('received_at').notNull().defaultNow(),
    // Null when the device had no GPS fix. x is longitude, y is latitude.
    location: geometry('location', { type: 'point', mode: 'xy', srid: 4326 }),
    speedKmh: doublePrecision('speed_kmh'),
    course: doublePrecision('course'),
    altitudeM: doublePrecision('altitude_m'),
    accuracyM: doublePrecision('accuracy_m'),
    ignition: boolean('ignition'),
    batteryPercent: doublePrecision('battery_percent'),
  },
  (table) => [
    // A report without a location must not block a position from the same moment.
    uniqueIndex('telemetry_tracker_recorded_at').on(
      table.trackerId,
      table.recordedAt,
      sql`(${table.location} is null)`,
    ),
    index('telemetry_vehicle_recorded_at').on(table.vehicleId, sql`${table.recordedAt} DESC`),
    check(
      'telemetry_speed_with_location',
      sql`(${table.location} is null) = (${table.speedKmh} is null)`,
    ),
  ],
);

/** Points only to reports that have a location. */
export const vehicleLatestPositions = pgTable('vehicle_latest_positions', {
  vehicleId: uuid('vehicle_id')
    .primaryKey()
    .references(() => vehicles.id),
  companyId: text('company_id').notNull(),
  telemetryId: bigint('telemetry_id', { mode: 'bigint' })
    .notNull()
    .references(() => telemetry.id),
  fixTime: time('fix_time').notNull(),
});
