import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  geometry,
  index,
  integer,
  pgEnum,
  pgPolicy,
  pgRole,
  pgTable,
  primaryKey,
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
  uuid('company_id')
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

export const vehicleType = pgEnum('vehicle_type', ['truck', 'coveredVan']);

export const paperKind = pgEnum('paper_kind', [
  'registration',
  'fitness',
  'insurance',
  'routePermit',
]);

export const licenseType = pgEnum('license_type', ['light', 'medium', 'heavy']);

/** Why a driver cannot drive. Null in the table when they can. */
export const driverAway = pgEnum('driver_away', ['onLeave', 'absent']);

/**
 * What was uploaded. The file itself is in the storage, under fileKey(). The cleanup job
 * deletes a file, and its row, once nothing refers to it.
 */
export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [
    unique('files_company_id_id').on(table.companyId, table.id),
    companyOnly('files_company', table.companyId),
  ],
);

export const depots = pgTable(
  'depots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    name: text('name').notNull(),
    address: text('address').notNull(),
    location: geometry('location', { type: 'point', mode: 'xy', srid: 4326 }).notNull(),
    createdAt: time('created_at').notNull().defaultNow(),
    // Removing keeps the row, because removed vehicles and drivers refer to it.
    removedAt: time('removed_at'),
  },
  (table) => [
    unique('depots_company_id_id').on(table.companyId, table.id),
    uniqueIndex('depots_company_name')
      .on(table.companyId, sql`lower(${table.name})`)
      .where(sql`${table.removedAt} is null`),
    companyOnly('depots_company', table.companyId),
  ],
);

/** The nullable details are only missing on vehicles from before the Vehicles page. */
export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    // Such as TRK-1042. Called the vehicle ID in the app. It never changes.
    name: text('name').notNull(),
    plate: text('plate'),
    type: vehicleType('type'),
    model: text('model'),
    capacityTonnes: doublePrecision('capacity_tonnes'),
    depotId: uuid('depot_id'),
    odometerKm: integer('odometer_km'),
    nextServiceKm: integer('next_service_km'),
    // Filled in for a new trip. Stays when the driver is removed, so that Undo brings it back.
    usualDriverId: uuid('usual_driver_id'),
    createdAt: time('created_at').notNull().defaultNow(),
    // Removing keeps the row, because telemetry refers to it.
    removedAt: time('removed_at'),
  },
  (table) => [
    // For the foreign keys that keep a row and its vehicle in one company.
    unique('vehicles_company_id_id').on(table.companyId, table.id),
    uniqueIndex('vehicles_company_name')
      .on(table.companyId, sql`lower(${table.name})`)
      .where(sql`${table.removedAt} is null`),
    uniqueIndex('vehicles_company_plate')
      .on(table.companyId, samePlate(table.plate))
      .where(sql`${table.removedAt} is null`),
    sameCompany('vehicles_depot_fk', table.companyId, table.depotId, depots),
    sameCompany('vehicles_usual_driver_fk', table.companyId, table.usualDriverId, drivers),
    index('vehicles_usual_driver').on(table.usualDriverId),
    companyOnly('vehicles_company', table.companyId),
  ],
);

/** A kind without a row has neither a date nor a scan. */
export const vehiclePapers = pgTable(
  'vehicle_papers',
  {
    companyId: companyId(),
    vehicleId: uuid('vehicle_id').notNull(),
    kind: paperKind('kind').notNull(),
    expiresOn: date('expires_on'),
    fileId: uuid('file_id'),
  },
  (table) => [
    primaryKey({ columns: [table.vehicleId, table.kind] }),
    sameCompanyVehicle('vehicle_papers_vehicle_fk', table),
    sameCompany('vehicle_papers_file_fk', table.companyId, table.fileId, files),
    companyOnly('vehicle_papers_company', table.companyId),
  ],
);

/** Each time in the workshop. The vehicle is there now when `ended_at` is null. */
export const vehicleMaintenance = pgTable(
  'vehicle_maintenance',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    vehicleId: uuid('vehicle_id').notNull(),
    reason: text('reason').notNull(),
    expectedBackOn: date('expected_back_on').notNull(),
    startedAt: time('started_at').notNull(),
    endedAt: time('ended_at'),
  },
  (table) => [
    uniqueIndex('vehicle_maintenance_one_open')
      .on(table.vehicleId)
      .where(sql`${table.endedAt} is null`),
    index('vehicle_maintenance_vehicle').on(table.vehicleId, sql`${table.startedAt} DESC`),
    sameCompanyVehicle('vehicle_maintenance_vehicle_fk', table),
    companyOnly('vehicle_maintenance_company', table.companyId),
  ],
);

export const drivers = pgTable(
  'drivers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    name: text('name').notNull(),
    phoneNumber: text('phone_number').notNull(),
    emergencyContact: text('emergency_contact'),
    depotId: uuid('depot_id').notNull(),
    licenseType: licenseType('license_type').notNull(),
    licenseNumber: text('license_number').notNull(),
    licenseExpiresOn: date('license_expires_on').notNull(),
    photoFileId: uuid('photo_file_id'),
    // Lasts until someone changes it.
    away: driverAway('away'),
    createdAt: time('created_at').notNull().defaultNow(),
    // Removing keeps the row, because the history of vehicles refers to it.
    removedAt: time('removed_at'),
  },
  (table) => [
    unique('drivers_company_id_id').on(table.companyId, table.id),
    uniqueIndex('drivers_company_phone')
      .on(table.companyId, phoneDigits(table.phoneNumber))
      .where(sql`${table.removedAt} is null`),
    sameCompany('drivers_depot_fk', table.companyId, table.depotId, depots),
    sameCompany('drivers_photo_fk', table.companyId, table.photoFileId, files),
    companyOnly('drivers_company', table.companyId),
  ],
);

/**
 * A planned journey. It is scheduled until `started_at`, and on the road until `ended_at`.
 * Every trip has at least two stops.
 */
export const trips = pgTable(
  'trips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: companyId(),
    vehicleId: uuid('vehicle_id').notNull(),
    // Null while the trip still needs a driver.
    driverId: uuid('driver_id'),
    startedAt: time('started_at'),
    endedAt: time('ended_at'),
    createdAt: time('created_at').notNull().defaultNow(),
  },
  (table) => [
    unique('trips_company_id_id').on(table.companyId, table.id),
    uniqueIndex('trips_vehicle_one_on_the_road')
      .on(table.vehicleId)
      .where(sql`${table.startedAt} is not null and ${table.endedAt} is null`),
    uniqueIndex('trips_driver_one_on_the_road')
      .on(table.driverId)
      .where(sql`${table.startedAt} is not null and ${table.endedAt} is null`),
    index('trips_vehicle').on(table.vehicleId),
    index('trips_driver').on(table.driverId),
    check(
      'trips_ends_after_start',
      sql`${table.endedAt} is null or (${table.startedAt} is not null and ${table.endedAt} >= ${table.startedAt})`,
    ),
    sameCompanyVehicle('trips_vehicle_fk', table),
    sameCompany('trips_driver_fk', table.companyId, table.driverId, drivers),
    companyOnly('trips_company', table.companyId),
  ],
);

/** Where a trip goes, in order of `position`. The first is where it starts. */
export const tripStops = pgTable(
  'trip_stops',
  {
    companyId: companyId(),
    tripId: uuid('trip_id').notNull(),
    position: integer('position').notNull(),
    place: text('place').notNull(),
    // For the first stop, when the trip should leave.
    dueAt: time('due_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tripId, table.position] }),
    sameCompany('trip_stops_trip_fk', table.companyId, table.tripId, trips),
    companyOnly('trip_stops_company', table.companyId),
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
      .on(table.companyId, phoneDigits(table.phoneNumber))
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
    userId: uuid('user_id')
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
  return sameCompany(name, table.companyId, table.vehicleId, vehicles);
}

/** A foreign key that includes the company, so a row cannot refer to another company's. */
function sameCompany(
  name: string,
  ownCompany: AnyPgColumn,
  ownColumn: AnyPgColumn,
  target: { companyId: AnyPgColumn; id: AnyPgColumn },
) {
  return foreignKey({
    name,
    columns: [ownCompany, ownColumn],
    foreignColumns: [target.companyId, target.id],
  });
}

/** Two phone numbers are the same when their digits are. */
export function phoneDigits(phoneNumber: AnyPgColumn | string) {
  return sql`regexp_replace(${phoneNumber}, '[^0-9]', '', 'g')`;
}

/** Two plates are the same whatever their spaces, hyphens and capitals. */
export function samePlate(plate: AnyPgColumn | string) {
  return sql`regexp_replace(lower(${plate}), '[[:space:]-]', '', 'g')`;
}
