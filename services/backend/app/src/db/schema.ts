import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  doublePrecision,
  foreignKey,
  geometry,
  index,
  integer,
  pgEnum,
  pgPolicy,
  pgRole,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { organization, user } from './auth-schema';

export * from './auth-schema';

const time = (name: string) => timestamp(name, { withTimezone: true });

const companyId = () =>
  text('company_id')
    .notNull()
    .references(() => organization.id);

/** Limits a table to the company that withCompany() sets. The migrations add FORCE. */
const companyOnly = (name: string, column: AnyPgColumn) =>
  pgPolicy(name, {
    using: sql`${column} = app_current_company()`,
    withCheck: sql`${column} = app_current_company()`,
  });

/**
 * Lets the functions owned by app_owner find a tracker's company, which the worker must
 * know before it can use withCompany(). The app itself never connects as app_owner.
 */
const ownerLookup = (name: string) =>
  pgPolicy(name, { for: 'select', to: pgRole('app_owner').existing(), using: sql`true` });

/** Which system a report came through. Add a value together with its adapter. */
export const sourceName = pgEnum('source_name', ['traccar']);

export const trackerKind = pgEnum('tracker_kind', ['phone', 'vehicle_tracker', 'simulator']);

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    name: text('name').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [
    // For the foreign keys that keep a row and its vehicle in one company.
    unique('vehicles_company_id_id').on(table.companyId, table.id),
    companyOnly('vehicles_company', table.companyId),
  ],
);

/** The company is the current one. Older assignments can belong to other companies. */
export const trackers = pgTable(
  'trackers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    // Works like a key: whoever has it can send positions. Called the number in the app.
    uniqueId: text('unique_id').notNull().unique(),
    numberRenewedAt: time('number_renewed_at'),
    phoneNumber: text('phone_number'),
    kind: trackerKind('kind').notNull(),
    faulty: boolean('faulty').notNull().default(false),
    // The newest report under the current unique_id, with or without a vehicle.
    lastSignalAt: time('last_signal_at'),
    lastLocation: geometry('last_location', { type: 'point', mode: 'xy', srid: 4326 }),
    lastBatteryPercent: doublePrecision('last_battery_percent'),
    createdAt: time('created_at').notNull().defaultNow(),
    // Removing keeps the row, because telemetry refers to it.
    removedAt: time('removed_at'),
  },
  (table) => [
    uniqueIndex('trackers_company_phone')
      .on(table.companyId, sql`regexp_replace(${table.phoneNumber}, '[^0-9]', '', 'g')`)
      .where(sql`${table.removedAt} is null`),
    companyOnly('trackers_company', table.companyId),
    ownerLookup('trackers_lookup'),
  ],
);

// Constraints in the migrations stop a tracker, and a vehicle, having overlapping assignments.
export const trackerAssignments = pgTable(
  'tracker_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    trackerId: uuid('tracker_id')
      .notNull()
      .references(() => trackers.id),
    vehicleId: uuid('vehicle_id').notNull(),
    startsAt: time('starts_at').notNull(),
    endsAt: time('ends_at'),
  },
  (table) => [
    sameCompanyVehicle('tracker_assignments_vehicle_fk', table),
    companyOnly('tracker_assignments_company', table.companyId),
    ownerLookup('tracker_assignments_lookup'),
  ],
);

/** Every report from every tracker, with or without a location. */
export const telemetry = pgTable(
  'telemetry',
  {
    id: bigint('id', { mode: 'bigint' }).primaryKey().generatedAlwaysAsIdentity(),
    companyId: companyId(),
    vehicleId: uuid('vehicle_id').notNull(),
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
    sameCompanyVehicle('telemetry_vehicle_fk', table),
    companyOnly('telemetry_company', table.companyId),
  ],
);

/** Points only to reports that have a location. */
export const vehicleLatestPositions = pgTable(
  'vehicle_latest_positions',
  {
    vehicleId: uuid('vehicle_id').primaryKey(),
    companyId: companyId(),
    telemetryId: bigint('telemetry_id', { mode: 'bigint' })
      .notNull()
      .references(() => telemetry.id),
    fixTime: time('fix_time').notNull(),
  },
  (table) => [
    sameCompanyVehicle('vehicle_latest_positions_vehicle_fk', table),
    companyOnly('vehicle_latest_positions_company', table.companyId),
  ],
);

/** Hashes of the newest passwords each person has used, so they cannot be used again. */
export const passwordHistory = pgTable(
  'password_history',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    hash: text('hash').notNull(),
  },
  (table) => [unique('password_history_user_id_hash').on(table.userId, table.hash)],
);

/** Recent sign-in tries by email, whether or not the email has an account. */
export const signInAttempts = pgTable('sign_in_attempts', {
  email: text('email').primaryKey(),
  tries: integer('tries').notNull(),
  lastTriedAt: time('last_tried_at').notNull(),
});

function sameCompanyVehicle(
  name: string,
  table: { companyId: AnyPgColumn; vehicleId: AnyPgColumn },
) {
  return foreignKey({
    name,
    columns: [table.companyId, table.vehicleId],
    foreignColumns: [vehicles.companyId, vehicles.id],
  });
}
