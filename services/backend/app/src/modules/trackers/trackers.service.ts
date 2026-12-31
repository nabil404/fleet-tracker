import { randomInt } from 'node:crypto';
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Page } from '@tracker/types/pagination';
import type {
  Tracker,
  TrackerEvent,
  TrackerList,
  TrackerSetup,
  TrackerStatus,
} from '@tracker/types/trackers';
import { and, asc, count, desc, eq, isNotNull, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import { CodedException } from '@/common/errors/coded.exception';
import { offsetOf, type PageRequest } from '@/common/pagination/pagination';
import { CONFIG, type AppConfig } from '@/config/config';
import { DB, type Database } from '@/db/database';
import { trackerAssignments, trackers, vehicles } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import { TELEMETRY_SOURCE } from '../sources/constants/sources.tokens';
import type { TelemetrySource } from '../sources/interfaces/telemetry-source.interface';
import { trackerSetup } from './tracker-setup';
import { trackerStatus } from './tracker-status';

type TrackerRow = typeof trackers.$inferSelect;

export type TrackerQuery = PageRequest & {
  /** Part of the number, the phone number or the vehicle's name. */
  q?: string;
  status?: TrackerStatus;
  linked?: boolean;
};

@Injectable()
export class TrackersService {
  private readonly logger = new Logger(TrackersService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(TELEMETRY_SOURCE) private readonly source: TelemetrySource,
  ) {}

  /** Newest first. `status` and `linked` choose the tab, which the counts leave out. */
  list(companyId: string, query: TrackerQuery): Promise<TrackerList> {
    const { page, limit, q, status, linked } = query;
    const found = and(inUse(companyId), q ? contains(q) : undefined);
    const tab = and(
      status && eq(trackerStatus, status),
      linked === undefined ? undefined : linked ? isNotNull(vehicles.id) : isNull(vehicles.id),
    );
    return withCompany(this.db, companyId, async (tx) => {
      const data = await selectTrackers(tx, and(found, tab)).limit(limit).offset(offsetOf(query));
      const [{ total, ...counts }] = await tx
        .select({
          total: countWhere(tab ?? sql`true`),
          all: count(),
          connected: countWhere(eq(trackerStatus, 'connected')),
          waiting: countWhere(eq(trackerStatus, 'waiting')),
          offline: countWhere(eq(trackerStatus, 'offline')),
          faulty: countWhere(eq(trackerStatus, 'faulty')),
          notLinked: countWhere(isNull(vehicles.id)),
        })
        .from(trackers)
        .leftJoin(trackerAssignments, currentAssignment)
        .leftJoin(vehicles, eq(vehicles.id, trackerAssignments.vehicleId))
        .where(found);
      return { data: data.map(toTracker), pagination: { page, limit, total }, counts };
    });
  }

  get(companyId: string, id: string): Promise<Tracker> {
    return withCompany(this.db, companyId, (tx) => readTracker(tx, companyId, id));
  }

  async create(companyId: string, phoneNumber: string): Promise<Tracker> {
    await this.change(companyId, (tx) => refuseTakenPhone(tx, companyId, phoneNumber));
    const uniqueId = await this.registerNumber();
    return this.change(companyId, async (tx) => {
      const [{ id }] = await tx
        .insert(trackers)
        .values({ companyId, uniqueId, phoneNumber, kind: 'phone' })
        .returning();
      return readTracker(tx, companyId, id);
    });
  }

  update(
    companyId: string,
    id: string,
    values: { phoneNumber?: string; faulty?: boolean },
  ): Promise<Tracker> {
    return this.change(companyId, async (tx) => {
      await lockTracker(tx, companyId, id);
      if (values.phoneNumber) await refuseTakenPhone(tx, companyId, values.phoneNumber, id);
      await updateTracker(tx, id, values);
      return readTracker(tx, companyId, id);
    });
  }

  /** Moves the tracker to a vehicle, or takes it off its vehicle. */
  link(companyId: string, id: string, vehicleId: string | null): Promise<Tracker> {
    return this.change(companyId, async (tx) => {
      await lockTracker(tx, companyId, id);
      const { vehicle } = await readTracker(tx, companyId, id);
      if ((vehicle?.id ?? null) !== vehicleId) {
        const at = await currentTime(tx);
        await endAssignment(tx, id, at);
        if (vehicleId) await startAssignment(tx, companyId, id, vehicleId, at);
      }
      return readTracker(tx, companyId, id);
    });
  }

  /** Puts a spare tracker on the vehicle and marks this one faulty. Returns the spare. */
  replace(companyId: string, id: string, spareId: string): Promise<Tracker> {
    return this.change(companyId, async (tx) => {
      // Always in the same order, so that two replacements cannot wait for each other.
      for (const each of [id, spareId].sort()) await lockTracker(tx, companyId, each);
      const { vehicle } = await readTracker(tx, companyId, id);
      const spare = await readTracker(tx, companyId, spareId);
      if (!vehicle) throw new ConflictException('This tracker is on no vehicle');
      if (spare.vehicle || spare.status === 'faulty') {
        throw new ConflictException('The other tracker is not free');
      }
      const at = await currentTime(tx);
      await endAssignment(tx, id, at);
      await updateTracker(tx, id, { faulty: true });
      await startAssignment(tx, companyId, spareId, vehicle.id, at);
      return readTracker(tx, companyId, spareId);
    });
  }

  /** The old number stops working at once, because reports are matched by number. */
  async renewNumber(companyId: string, id: string): Promise<Tracker> {
    await this.get(companyId, id);
    const uniqueId = await this.registerNumber();
    return this.change(companyId, async (tx) => {
      await lockTracker(tx, companyId, id);
      await updateTracker(tx, id, {
        uniqueId,
        numberRenewedAt: await currentTime(tx),
        lastSignalAt: null,
        lastLocation: null,
        lastBatteryPercent: null,
      });
      return readTracker(tx, companyId, id);
    });
  }

  async remove(companyId: string, id: string): Promise<void> {
    await this.change(companyId, async (tx) => {
      await lockTracker(tx, companyId, id);
      const removedAt = await currentTime(tx);
      await endAssignment(tx, id, removedAt);
      await updateTracker(tx, id, { removedAt });
    });
  }

  /** Undoes remove(). The tracker gets its vehicle back unless that has another one now. */
  restore(companyId: string, id: string): Promise<Tracker> {
    return this.change(companyId, async (tx) => {
      const { removedAt, phoneNumber } = await lockTracker(tx, companyId, id, {
        evenRemoved: true,
      });
      if (removedAt) {
        if (phoneNumber) await refuseTakenPhone(tx, companyId, phoneNumber, id);
        await updateTracker(tx, id, { removedAt: null });
        await reopenAssignment(tx, id, removedAt);
      }
      return readTracker(tx, companyId, id);
    });
  }

  async setup(companyId: string, id: string): Promise<TrackerSetup> {
    const { number } = await this.get(companyId, id);
    return trackerSetup(number, this.config.gpsGatewayPublicUrl);
  }

  /** Newest first. */
  history(companyId: string, id: string, request: PageRequest): Promise<Page<TrackerEvent>> {
    return withCompany(this.db, companyId, async (tx) => {
      await readTracker(tx, companyId, id);
      const ofTracker = and(
        eq(trackerAssignments.companyId, companyId),
        eq(trackerAssignments.trackerId, id),
      );
      const renewed = and(eq(trackers.id, id), isNotNull(trackers.numberRenewedAt));
      const links = tx
        .select({
          vehicleId: sql<string | null>`${vehicles.id}`,
          vehicleName: sql<string | null>`${vehicles.name}`,
          from: sql<Date>`${trackerAssignments.startsAt}`.mapWith(trackers.createdAt).as('from'),
          until: trackerAssignments.endsAt,
        })
        .from(trackerAssignments)
        .innerJoin(vehicles, eq(vehicles.id, trackerAssignments.vehicleId))
        .where(ofTracker);
      const renewals = tx
        .select({
          vehicleId: sql<string | null>`null::uuid`,
          vehicleName: sql<string | null>`null::text`,
          from: sql<Date>`${trackers.numberRenewedAt}`.mapWith(trackers.createdAt).as('from'),
          until: sql<Date | null>`null::timestamptz`,
        })
        .from(trackers)
        .where(renewed);
      const rows = await unionAll(links, renewals)
        .orderBy(sql`"from" desc`)
        .limit(request.limit)
        .offset(offsetOf(request));
      const total =
        (await tx.$count(trackerAssignments, ofTracker)) + (await tx.$count(trackers, renewed));
      return { data: rows.map(toEvent), pagination: { ...request, total } };
    });
  }

  /**
   * Makes a number and adds it to the GPS gateway. Do this before anyone sees the number:
   * the gateway keeps refusing one that a phone used too early.
   */
  private async registerNumber(): Promise<string> {
    const uniqueId = newNumber();
    try {
      await this.source.register(uniqueId);
    } catch (error) {
      this.logger.error(`Could not register a tracker: ${(error as Error).message}`);
      throw new CodedException(
        503,
        'GPS_GATEWAY_UNAVAILABLE',
        'The GPS gateway did not accept the tracker',
      );
    }
    return uniqueId;
  }

  /** Two people can pass the checks at once. The database then refuses the second. */
  private async change<T>(companyId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    try {
      return await withCompany(this.db, companyId, work);
    } catch (error) {
      if (violates(error, 'trackers_company_phone')) throw phoneTaken();
      if (violates(error, 'tracker_assignments_one_per_vehicle')) throw vehicleHasTracker();
      throw error;
    }
  }
}

/** 16 random digits that do not start with 0. */
const newNumber = () =>
  Array.from({ length: 16 }, (_, i) => (i === 0 ? randomInt(1, 10) : randomInt(10))).join('');

const inUse = (companyId: string, id?: string) =>
  and(
    eq(trackers.companyId, companyId),
    isNull(trackers.removedAt),
    id ? eq(trackers.id, id) : undefined,
  );

const currentAssignment = and(
  eq(trackerAssignments.trackerId, trackers.id),
  eq(trackerAssignments.companyId, trackers.companyId),
  isNull(trackerAssignments.endsAt),
);

const contains = (text: string) =>
  sql`strpos(lower(concat_ws(' ', ${trackers.uniqueId}, ${trackers.phoneNumber}, ${vehicles.name})), lower(${text})) > 0`;

const countWhere = (condition: SQL) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

const selectTrackers = (tx: Transaction, where: SQL | undefined) =>
  tx
    .select({
      tracker: trackers,
      status: trackerStatus,
      vehicle: { id: vehicles.id, name: vehicles.name },
    })
    .from(trackers)
    .leftJoin(trackerAssignments, currentAssignment)
    .leftJoin(vehicles, eq(vehicles.id, trackerAssignments.vehicleId))
    .where(where)
    .orderBy(desc(trackers.createdAt), asc(trackers.id));

type SelectedTracker = Awaited<ReturnType<typeof selectTrackers>>[number];

async function readTracker(tx: Transaction, companyId: string, id: string): Promise<Tracker> {
  const [row] = await selectTrackers(tx, inUse(companyId, id));
  if (!row) throw noSuchTracker();
  return toTracker(row);
}

function toTracker({ tracker, status, vehicle }: SelectedTracker): Tracker {
  const { lastSignalAt, lastLocation } = tracker;
  return {
    id: tracker.id,
    number: tracker.uniqueId,
    phoneNumber: tracker.phoneNumber,
    status,
    vehicle,
    lastSignal: lastSignalAt && {
      at: lastSignalAt.toISOString(),
      location: lastLocation && { latitude: lastLocation.y, longitude: lastLocation.x },
      batteryPercent: tracker.lastBatteryPercent,
    },
  };
}

/** A row without a vehicle is the renewal of the number. */
function toEvent(row: {
  vehicleId: string | null;
  vehicleName: string | null;
  from: Date;
  until: Date | null;
}): TrackerEvent {
  const at = row.from.toISOString();
  if (row.vehicleId === null || row.vehicleName === null) return { type: 'numberRenewed', at };
  const vehicle = { id: row.vehicleId, name: row.vehicleName };
  return { type: 'vehicle', vehicle, from: at, until: row.until?.toISOString() ?? null };
}

/** Changes to one tracker wait for each other here. */
async function lockTracker(
  tx: Transaction,
  companyId: string,
  id: string,
  { evenRemoved = false } = {},
): Promise<TrackerRow> {
  const [row] = await tx
    .select()
    .from(trackers)
    .where(and(eq(trackers.companyId, companyId), eq(trackers.id, id)))
    .for('update');
  if (!row || (row.removedAt && !evenRemoved)) throw noSuchTracker();
  return row;
}

const updateTracker = (tx: Transaction, id: string, values: Partial<TrackerRow>) =>
  tx.update(trackers).set(values).where(eq(trackers.id, id));

/** Read after the lock, so it is later than every change made before. */
async function currentTime(tx: Transaction): Promise<Date> {
  const { rows } = await tx.execute<{ ms: number }>(
    sql`select floor(extract(epoch from clock_timestamp()) * 1000)::float8 as ms`,
  );
  return new Date(rows[0].ms);
}

const endAssignment = (tx: Transaction, trackerId: string, endsAt: Date) =>
  tx
    .update(trackerAssignments)
    .set({ endsAt })
    .where(and(eq(trackerAssignments.trackerId, trackerId), isNull(trackerAssignments.endsAt)));

async function startAssignment(
  tx: Transaction,
  companyId: string,
  trackerId: string,
  vehicleId: string,
  startsAt: Date,
): Promise<void> {
  const known = await tx.$count(
    vehicles,
    and(eq(vehicles.companyId, companyId), eq(vehicles.id, vehicleId)),
  );
  if (!known) throw new NotFoundException('No such vehicle');
  await tx.insert(trackerAssignments).values({ companyId, trackerId, vehicleId, startsAt });
}

/** Leaves the tracker without a vehicle when another tracker is on it by now. */
async function reopenAssignment(tx: Transaction, trackerId: string, endedAt: Date): Promise<void> {
  try {
    // A savepoint, so that a refusal does not undo the rest.
    await tx.transaction((inner) =>
      inner
        .update(trackerAssignments)
        .set({ endsAt: null })
        .where(
          and(eq(trackerAssignments.trackerId, trackerId), eq(trackerAssignments.endsAt, endedAt)),
        ),
    );
  } catch (error) {
    if (!violates(error, 'tracker_assignments_one_per_vehicle')) throw error;
  }
}

async function refuseTakenPhone(
  tx: Transaction,
  companyId: string,
  phoneNumber: string,
  ownId?: string,
): Promise<void> {
  const [other] = await tx
    .select({ id: trackers.id })
    .from(trackers)
    .where(
      and(
        inUse(companyId),
        ownId ? ne(trackers.id, ownId) : undefined,
        // The same expression as the unique index.
        sql`regexp_replace(${trackers.phoneNumber}, '[^0-9]', '', 'g') = ${phoneNumber.replace(/\D/g, '')}`,
      ),
    );
  if (!other) return;
  const { vehicle } = await readTracker(tx, companyId, other.id);
  throw phoneTaken(vehicle?.name);
}

function violates(error: unknown, constraint: string): boolean {
  const { cause } = error as { cause?: { constraint?: string } };
  return cause?.constraint === constraint;
}

const noSuchTracker = () => new NotFoundException('No such tracker');

const vehicleHasTracker = () =>
  new CodedException(409, 'VEHICLE_HAS_TRACKER', 'Another tracker is on this vehicle');

const phoneTaken = (vehicleName?: string) =>
  new CodedException(
    409,
    'TRACKER_PHONE_TAKEN',
    'Another tracker has this phone number',
    vehicleName ? { vehicleName } : {},
  );
