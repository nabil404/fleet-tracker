import { randomInt } from 'node:crypto';
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { mayEdit } from '@tracker/types/access';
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
import { countWhere } from '@/db/count-where';
import { DB, type Database } from '@/db/database';
import { changeFleet, currentTime } from '@/db/fleet-change';
import { phoneDigits, trackerAssignments, trackers, vehicles } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import type { ActiveCompany } from '../company/memberships';
import { requireOwnDepot } from '../company/own-depot';
import { TELEMETRY_SOURCE } from '../sources/constants/sources.tokens';
import type { TelemetrySource } from '../sources/interfaces/telemetry-source.interface';
import { currentTrackerLink, linkTracker, relinkTracker, unlinkTracker } from './tracker-links';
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
  list(company: ActiveCompany, query: TrackerQuery): Promise<TrackerList> {
    const { id: companyId } = company;
    const { page, limit, q, status, linked } = query;
    const found = and(inUse(companyId), q ? contains(q, company) : undefined);
    const tab = and(
      status && eq(trackerStatus, status),
      linked === undefined ? undefined : linked ? isNotNull(vehicles.id) : isNull(vehicles.id),
    );
    return withCompany(this.db, companyId, async (tx) => {
      const data = await selectTrackers(tx, and(found, tab)).limit(limit).offset(offsetOf(query));
      const [{ total, ...counts }] = await tx
        .select({
          total: countWhere(tab),
          all: count(),
          connected: countWhere(eq(trackerStatus, 'connected')),
          waiting: countWhere(eq(trackerStatus, 'waiting')),
          offline: countWhere(eq(trackerStatus, 'offline')),
          faulty: countWhere(eq(trackerStatus, 'faulty')),
          notLinked: countWhere(isNull(vehicles.id)),
        })
        .from(trackers)
        .leftJoin(trackerAssignments, currentTrackerLink)
        .leftJoin(vehicles, eq(vehicles.id, trackerAssignments.vehicleId))
        .where(found);
      return {
        data: data.map((row) => toTracker(row, company)),
        pagination: { page, limit, total },
        counts,
      };
    });
  }

  get(company: ActiveCompany, id: string): Promise<Tracker> {
    return withCompany(this.db, company.id, (tx) => readTracker(tx, company, id));
  }

  async create(company: ActiveCompany, phoneNumber: string): Promise<Tracker> {
    const { id: companyId } = company;
    const check = (tx: Transaction) => refuseTakenPhone(tx, company, phoneNumber);
    // Checked before the gateway learns of the tracker, and again when it is saved.
    await withCompany(this.db, companyId, check);
    const uniqueId = await this.registerNumber();
    return changeFleet(this.db, companyId, async (tx) => {
      await check(tx);
      const [{ id }] = await tx
        .insert(trackers)
        .values({ companyId, uniqueId, phoneNumber, kind: 'phone' })
        .returning();
      return readTracker(tx, company, id);
    });
  }

  update(
    company: ActiveCompany,
    id: string,
    values: { phoneNumber?: string; faulty?: boolean },
  ): Promise<Tracker> {
    return changeFleet(this.db, company.id, async (tx) => {
      await lockTracker(tx, company.id, id);
      await requireOwnTracker(tx, company, id);
      if (values.phoneNumber) await refuseTakenPhone(tx, company, values.phoneNumber, id);
      await updateTracker(tx, id, values);
      return readTracker(tx, company, id);
    });
  }

  /** Moves the tracker to a vehicle, or takes it off its vehicle. */
  link(company: ActiveCompany, id: string, vehicleId: string | null): Promise<Tracker> {
    return changeFleet(this.db, company.id, async (tx) => {
      await lockTracker(tx, company.id, id);
      const { vehicle } = await requireOwnTracker(tx, company, id);
      if ((vehicle?.id ?? null) !== vehicleId) {
        const at = await currentTime(tx);
        await unlinkTracker(tx, { trackerId: id }, at);
        if (vehicleId) await linkTracker(tx, company, id, vehicleId, at);
      }
      return readTracker(tx, company, id);
    });
  }

  /** Puts a spare tracker on the vehicle and marks this one faulty. Returns the spare. */
  replace(company: ActiveCompany, id: string, spareId: string): Promise<Tracker> {
    return changeFleet(this.db, company.id, async (tx) => {
      const { vehicle } = await requireOwnTracker(tx, company, id);
      const spare = await readTracker(tx, company, spareId);
      if (!vehicle) throw new ConflictException('This tracker is on no vehicle');
      if (spare.vehicle || spare.status === 'faulty') {
        throw new ConflictException('The other tracker is not free');
      }
      const at = await currentTime(tx);
      await unlinkTracker(tx, { trackerId: id }, at);
      await updateTracker(tx, id, { faulty: true });
      await linkTracker(tx, company, spareId, vehicle.id, at);
      return readTracker(tx, company, spareId);
    });
  }

  /** The old number stops working at once, because reports are matched by number. */
  async renewNumber(company: ActiveCompany, id: string): Promise<Tracker> {
    const check = (tx: Transaction) => requireOwnTracker(tx, company, id);
    // Checked before the gateway learns of the number, and again when it is saved.
    await withCompany(this.db, company.id, check);
    const uniqueId = await this.registerNumber();
    return changeFleet(this.db, company.id, async (tx) => {
      await lockTracker(tx, company.id, id);
      await check(tx);
      await updateTracker(tx, id, {
        uniqueId,
        numberRenewedAt: await currentTime(tx),
        lastSignalAt: null,
        lastLocation: null,
        lastBatteryPercent: null,
      });
      return readTracker(tx, company, id);
    });
  }

  async remove(company: ActiveCompany, id: string): Promise<void> {
    await changeFleet(this.db, company.id, async (tx) => {
      await lockTracker(tx, company.id, id);
      await requireOwnTracker(tx, company, id);
      const removedAt = await currentTime(tx);
      await unlinkTracker(tx, { trackerId: id }, removedAt);
      await updateTracker(tx, id, { removedAt });
    });
  }

  /** Undoes remove(). The tracker gets its vehicle back unless that has another one now. */
  restore(company: ActiveCompany, id: string): Promise<Tracker> {
    return changeFleet(this.db, company.id, async (tx) => {
      const { removedAt, phoneNumber } = await lockTracker(tx, company.id, id, {
        evenRemoved: true,
      });
      if (removedAt) {
        if (phoneNumber) await refuseTakenPhone(tx, company, phoneNumber, id);
        await updateTracker(tx, id, { removedAt: null });
        await relinkTracker(tx, { trackerId: id }, removedAt);
      }
      // Only now is it known which vehicle the tracker returned to. A refusal undoes it all.
      return requireOwnTracker(tx, company, id);
    });
  }

  async setup({ id: companyId }: ActiveCompany, id: string): Promise<TrackerSetup> {
    const [row] = await withCompany(this.db, companyId, (tx) =>
      selectTrackers(tx, inUse(companyId, id)),
    );
    if (!row) throw noSuchTracker();
    return trackerSetup(row.tracker.uniqueId, this.config.gpsGatewayPublicUrl);
  }

  /** Newest first. */
  history(company: ActiveCompany, id: string, request: PageRequest): Promise<Page<TrackerEvent>> {
    const { id: companyId } = company;
    return withCompany(this.db, companyId, async (tx) => {
      await readTracker(tx, company, id);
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

/** Searching the whole number would let a dispatcher find it, digit by digit. */
const contains = (text: string, { role }: ActiveCompany) =>
  sql`strpos(lower(concat_ws(' ', ${mayEdit(role, 'fleet') ? trackers.uniqueId : numberEnd}, ${trackers.phoneNumber}, ${vehicles.name})), lower(${text})) > 0`;

const numberEnd = sql<string>`right(${trackers.uniqueId}, 4)`;

const selectTrackers = (tx: Transaction, where: SQL | undefined) =>
  tx
    .select({
      tracker: trackers,
      status: trackerStatus,
      numberEnd,
      vehicle: { id: vehicles.id, name: vehicles.name },
      depotId: vehicles.depotId,
    })
    .from(trackers)
    .leftJoin(trackerAssignments, currentTrackerLink)
    .leftJoin(vehicles, eq(vehicles.id, trackerAssignments.vehicleId))
    .where(where)
    .orderBy(desc(trackers.createdAt), asc(trackers.id));

type SelectedTracker = Awaited<ReturnType<typeof selectTrackers>>[number];

async function readTracker(tx: Transaction, company: ActiveCompany, id: string): Promise<Tracker> {
  const [row] = await selectTrackers(tx, inUse(company.id, id));
  if (!row) throw noSuchTracker();
  return toTracker(row, company);
}

/** For a change. A tracker is in the depot of its vehicle, and in everyone's while on none. */
async function requireOwnTracker(
  tx: Transaction,
  company: ActiveCompany,
  id: string,
): Promise<Tracker> {
  const tracker = await readTracker(tx, company, id);
  if (tracker.vehicle) requireOwnDepot(company, tracker.depotId);
  return tracker;
}

function toTracker(
  { tracker, status, numberEnd, vehicle, depotId }: SelectedTracker,
  { role }: ActiveCompany,
): Tracker {
  const { lastSignalAt, lastLocation } = tracker;
  return {
    id: tracker.id,
    ...(mayEdit(role, 'fleet') && { number: tracker.uniqueId }),
    numberEnd,
    phoneNumber: tracker.phoneNumber,
    status,
    vehicle,
    depotId,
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

/** Reports from the tracker wait until the change is done. */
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

async function refuseTakenPhone(
  tx: Transaction,
  company: ActiveCompany,
  phoneNumber: string,
  ownId?: string,
): Promise<void> {
  const [other] = await tx
    .select({ id: trackers.id })
    .from(trackers)
    .where(
      and(
        inUse(company.id),
        ownId ? ne(trackers.id, ownId) : undefined,
        eq(phoneDigits(trackers.phoneNumber), phoneDigits(phoneNumber)),
      ),
    );
  if (!other) return;
  const { vehicle } = await readTracker(tx, company, other.id);
  throw phoneTaken(vehicle?.name);
}

const noSuchTracker = () => new NotFoundException('No such tracker');

const phoneTaken = (vehicleName?: string) =>
  new CodedException(
    409,
    'TRACKER_PHONE_TAKEN',
    'Another tracker has this phone number',
    vehicleName ? { vehicleName } : {},
  );
