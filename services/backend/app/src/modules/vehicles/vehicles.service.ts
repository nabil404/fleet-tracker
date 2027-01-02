import { Inject, Injectable, NotFoundException, type StreamableFile } from '@nestjs/common';
import { mayEdit } from '@tracker/types/access';
import type { Page } from '@tracker/types/pagination';
import type {
  DriverOfVehicle,
  FleetVehicle,
  Maintenance,
  Paper,
  PaperKind,
  VehicleDetails,
  VehicleDriver,
  VehicleList,
  VehicleType,
} from '@tracker/types/vehicles';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { CodedException } from '@/common/errors/coded.exception';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception';
import { offsetOf, type PageRequest } from '@/common/pagination/pagination';
import { CONFIG, type AppConfig } from '@/config/config';
import { countWhere } from '@/db/count-where';
import { DB, type Database } from '@/db/database';
import { expiresSoon, expiryStatus, startOfToday } from '@/db/expiry';
import { changeFleet, currentTime } from '@/db/fleet-change';
import {
  depots,
  driverAssignments,
  drivers,
  paperKind,
  samePlate,
  telemetry,
  trackerAssignments,
  trackers,
  vehicleLatestPositions,
  vehicleMaintenance,
  vehiclePapers,
  vehicles,
} from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import type { ActiveCompany } from '../company/memberships';
import { requireOwnDepot } from '../company/own-depot';
import { refuseRemovedDepot, requireDepot } from '../depots/depots.service';
import {
  inMaintenance,
  reassignDrivers,
  setDriversOfVehicle,
  unassignDrivers,
} from '../drivers/driver-links';
import { photoUrl } from '../drivers/photo-url';
import { FilesService } from '../files/files.service';
import { relinkTracker, setTrackerOfVehicle, unlinkTracker } from '../trackers/tracker-links';
import type {
  NewMaintenance,
  NewVehicle,
  VehicleChanges,
  VehicleQuery,
} from './fleet-vehicle.schema';
import { isMoving, vehicleStatus } from './vehicle-status';

type VehicleRow = typeof vehicles.$inferSelect;

const dayAssignment = alias(driverAssignments, 'day_assignment');
const nightAssignment = alias(driverAssignments, 'night_assignment');
const dayDriver = alias(drivers, 'day_driver');
const nightDriver = alias(drivers, 'night_driver');

/** How a vehicle joins what it has now. Each finds one row at most. */
const on = {
  maintenance: and(
    eq(vehicleMaintenance.vehicleId, vehicles.id),
    isNull(vehicleMaintenance.endedAt),
  ),
  trackerAssignment: and(
    eq(trackerAssignments.vehicleId, vehicles.id),
    isNull(trackerAssignments.endsAt),
  ),
  tracker: eq(trackers.id, trackerAssignments.trackerId),
  latestPosition: eq(vehicleLatestPositions.vehicleId, vehicles.id),
  position: eq(telemetry.id, vehicleLatestPositions.telemetryId),
  dayAssignment: and(
    eq(dayAssignment.vehicleId, vehicles.id),
    eq(dayAssignment.shift, 'day'),
    isNull(dayAssignment.endsAt),
  ),
  dayDriver: eq(dayDriver.id, dayAssignment.driverId),
  nightAssignment: and(
    eq(nightAssignment.vehicleId, vehicles.id),
    eq(nightAssignment.shift, 'night'),
    isNull(nightAssignment.endsAt),
  ),
  nightDriver: eq(nightDriver.id, nightAssignment.driverId),
};

@Injectable()
export class VehiclesService {
  private readonly timeZone: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) config: AppConfig,
    private readonly files: FilesService,
  ) {
    this.timeZone = config.timeZone;
  }

  /** By name. `show` chooses the tab, which the counts leave out. */
  list(company: ActiveCompany, query: VehicleQuery): Promise<VehicleList> {
    const { id: companyId } = company;
    const { page, limit, q, hasTracker, type, depotId: depotIds, show } = query;
    return withCompany(this.db, companyId, async (tx) => {
      const found = and(
        inUse(companyId),
        q ? contains(q) : undefined,
        type ? eq(vehicles.type, type) : undefined,
        depotIds && inArray(vehicles.depotId, depotIds),
        hasTracker === undefined
          ? undefined
          : hasTracker
            ? isNotNull(trackers.id)
            : isNull(trackers.id),
      );
      // Works out each vehicle's status once, for the filter and every count.
      const matches = tx.$with('matches').as(
        tx
          .select({
            id: vehicles.id,
            status: vehicleStatus.as('status'),
            papersExpiring: sql<boolean>`${this.papersExpiring(tx)}`.as('papers_expiring'),
          })
          .from(vehicles)
          .leftJoin(vehicleMaintenance, on.maintenance)
          .leftJoin(trackerAssignments, on.trackerAssignment)
          .leftJoin(trackers, on.tracker)
          .leftJoin(vehicleLatestPositions, on.latestPosition)
          .leftJoin(telemetry, on.position)
          .leftJoin(dayAssignment, on.dayAssignment)
          .leftJoin(dayDriver, on.dayDriver)
          .leftJoin(nightAssignment, on.nightAssignment)
          .leftJoin(nightDriver, on.nightDriver)
          .where(found),
      );
      const tabs = {
        available: inArray(matches.status, ['idle', 'parked']),
        active: eq(matches.status, 'active'),
        inMaintenance: eq(matches.status, 'inMaintenance'),
        offline: eq(matches.status, 'offline'),
        papersExpiring: sql`${matches.papersExpiring}`,
      };
      const tab = show && tabs[show];
      const [{ total, ...counts }] = await tx
        .with(matches)
        .select({
          total: countWhere(tab),
          all: count(),
          available: countWhere(tabs.available),
          active: countWhere(tabs.active),
          inMaintenance: countWhere(tabs.inMaintenance),
          offline: countWhere(tabs.offline),
          papersExpiring: countWhere(tabs.papersExpiring),
        })
        .from(matches);
      const ids = await tx
        .with(matches)
        .select({ id: matches.id })
        .from(matches)
        .innerJoin(vehicles, eq(vehicles.id, matches.id))
        .where(tab)
        .orderBy(asc(vehicles.name), asc(vehicles.id))
        .limit(limit)
        .offset(offsetOf(query));
      const data = await this.read(
        tx,
        company,
        ids.map(({ id }) => id),
      );
      return { data, pagination: { page, limit, total }, counts };
    });
  }

  get(company: ActiveCompany, id: string): Promise<VehicleDetails> {
    return withCompany(this.db, company.id, (tx) => this.readOne(tx, company, id));
  }

  /** The ID to suggest for a new vehicle. Never one that a removed vehicle had. */
  async nextName(companyId: string, type: VehicleType): Promise<string> {
    const { prefix, first } = NAMES[type];
    const [{ last }] = await withCompany(this.db, companyId, (tx) =>
      tx
        .select({
          last: sql<
            number | null
          >`max(substring(${vehicles.name} from ${`^${prefix}(\\d{1,9})$`})::int)`,
        })
        .from(vehicles)
        .where(eq(vehicles.companyId, companyId)),
    );
    return `${prefix}${Math.max(first, (last ?? 0) + 1)}`;
  }

  create(company: ActiveCompany, input: NewVehicle): Promise<VehicleDetails> {
    const { id: companyId } = company;
    const { papers, dayDriverId, nightDriverId, trackerId, ...values } = input;
    return changeFleet(this.db, companyId, async (tx) => {
      await refuseTakenName(tx, companyId, values.name);
      await refuseTakenPlate(tx, companyId, values.plate);
      requireOwnDepot(company, values.depotId);
      await requireDepot(tx, companyId, values.depotId);
      refuseEarlyService(values);
      const [{ id }] = await tx
        .insert(vehicles)
        .values({ companyId, ...values })
        .returning({ id: vehicles.id });
      await this.link(tx, company, id, { papers, dayDriverId, nightDriverId, trackerId });
      return this.readOne(tx, company, id);
    });
  }

  update(company: ActiveCompany, id: string, changes: VehicleChanges): Promise<VehicleDetails> {
    const { id: companyId } = company;
    const { papers, dayDriverId, nightDriverId, trackerId, ...values } = changes;
    return changeFleet(this.db, companyId, async (tx) => {
      const before = await requireOwnVehicle(tx, company, id);
      if (values.plate) await refuseTakenPlate(tx, companyId, values.plate, id);
      if (values.depotId) {
        requireOwnDepot(company, values.depotId);
        await requireDepot(tx, companyId, values.depotId);
      }
      const { odometerKm = before.odometerKm, nextServiceKm = before.nextServiceKm } = values;
      refuseEarlyService({ odometerKm, nextServiceKm });
      await updateVehicle(tx, id, values);
      await this.link(tx, company, id, { papers, dayDriverId, nightDriverId, trackerId });
      return this.readOne(tx, company, id);
    });
  }

  async remove(company: ActiveCompany, id: string): Promise<void> {
    await changeFleet(this.db, company.id, async (tx) => {
      await requireOwnVehicle(tx, company, id);
      const removedAt = await currentTime(tx);
      await unassignDrivers(tx, { vehicleId: id }, removedAt);
      await unlinkTracker(tx, { vehicleId: id }, removedAt);
      await updateVehicle(tx, id, { removedAt });
    });
  }

  /** Undoes remove(). Its drivers and tracker return unless they are somewhere else by now. */
  restore(company: ActiveCompany, id: string): Promise<VehicleDetails> {
    const { id: companyId } = company;
    return changeFleet(this.db, companyId, async (tx) => {
      const { removedAt, name, plate, depotId } = await requireOwnVehicle(tx, company, id, {
        evenRemoved: true,
      });
      if (removedAt) {
        await refuseTakenName(tx, companyId, name);
        if (plate) await refuseTakenPlate(tx, companyId, plate);
        if (depotId) await refuseRemovedDepot(tx, companyId, depotId);
        await updateVehicle(tx, id, { removedAt: null });
        await reassignDrivers(tx, { vehicleId: id }, removedAt);
        await relinkTracker(tx, { vehicleId: id }, removedAt);
      }
      return this.readOne(tx, company, id);
    });
  }

  /** The vehicle loses its drivers, and keeps its tracker. */
  sendToMaintenance(
    company: ActiveCompany,
    id: string,
    input: NewMaintenance,
  ): Promise<VehicleDetails> {
    const { id: companyId } = company;
    return changeFleet(this.db, companyId, async (tx) => {
      await requireOwnVehicle(tx, company, id);
      const open = and(eq(vehicleMaintenance.vehicleId, id), isNull(vehicleMaintenance.endedAt));
      if (await tx.$count(vehicleMaintenance, open)) throw inMaintenance();
      const startedAt = await currentTime(tx);
      await unassignDrivers(tx, { vehicleId: id }, startedAt);
      await tx.insert(vehicleMaintenance).values({ companyId, vehicleId: id, startedAt, ...input });
      return this.readOne(tx, company, id);
    });
  }

  returnToService(company: ActiveCompany, id: string): Promise<VehicleDetails> {
    const { id: companyId } = company;
    return changeFleet(this.db, companyId, async (tx) => {
      await requireOwnVehicle(tx, company, id);
      await tx
        .update(vehicleMaintenance)
        .set({ endedAt: await currentTime(tx) })
        .where(and(eq(vehicleMaintenance.vehicleId, id), isNull(vehicleMaintenance.endedAt)));
      return this.readOne(tx, company, id);
    });
  }

  /** Newest first. */
  maintenance(companyId: string, id: string, request: PageRequest): Promise<Page<Maintenance>> {
    return withCompany(this.db, companyId, async (tx) => {
      await requireVehicle(tx, companyId, id);
      const ofVehicle = and(
        eq(vehicleMaintenance.companyId, companyId),
        eq(vehicleMaintenance.vehicleId, id),
      );
      const rows = await tx
        .select()
        .from(vehicleMaintenance)
        .where(ofVehicle)
        .orderBy(desc(vehicleMaintenance.startedAt), asc(vehicleMaintenance.id))
        .limit(request.limit)
        .offset(offsetOf(request));
      const data = rows.map((row) => ({
        id: row.id,
        reason: row.reason,
        expectedBackOn: row.expectedBackOn,
        from: row.startedAt.toISOString(),
        until: row.endedAt?.toISOString() ?? null,
      }));
      const total = await tx.$count(vehicleMaintenance, ofVehicle);
      return { data, pagination: { ...request, total } };
    });
  }

  /** Who drove it, newest first. */
  drivers(companyId: string, id: string, request: PageRequest): Promise<Page<DriverOfVehicle>> {
    return withCompany(this.db, companyId, async (tx) => {
      await requireVehicle(tx, companyId, id);
      const ofVehicle = and(
        eq(driverAssignments.companyId, companyId),
        eq(driverAssignments.vehicleId, id),
      );
      const rows = await tx
        .select({ assignment: driverAssignments, driver: drivers })
        .from(driverAssignments)
        .innerJoin(drivers, eq(drivers.id, driverAssignments.driverId))
        .where(ofVehicle)
        .orderBy(desc(driverAssignments.startsAt), asc(driverAssignments.shift))
        .limit(request.limit)
        .offset(offsetOf(request));
      const data = rows.map(({ assignment, driver }) => ({
        driver: { id: driver.id, name: driver.name, photoUrl: photoUrl(driver) },
        shift: assignment.shift,
        from: assignment.startsAt.toISOString(),
        until: assignment.endsAt?.toISOString() ?? null,
      }));
      const total = await tx.$count(driverAssignments, ofVehicle);
      return { data, pagination: { ...request, total } };
    });
  }

  async setPaperFile(
    company: ActiveCompany,
    id: string,
    kind: PaperKind,
    bytes: Buffer,
  ): Promise<VehicleDetails> {
    const { id: companyId } = company;
    const check = (tx: Transaction) => requireOwnVehicle(tx, company, id);
    // Checked before anything is stored, and again when it is saved.
    await withCompany(this.db, companyId, check);
    return this.files.save(companyId, bytes, 'paper', async (tx, fileId) => {
      await check(tx);
      await savePaper(tx, { companyId, vehicleId: id, kind, fileId });
      return this.readOne(tx, company, id);
    });
  }

  removePaperFile(company: ActiveCompany, id: string, kind: PaperKind): Promise<void> {
    const { id: companyId } = company;
    return withCompany(this.db, companyId, async (tx) => {
      await requireOwnVehicle(tx, company, id);
      await savePaper(tx, { companyId, vehicleId: id, kind, fileId: null });
    });
  }

  async openPaperFile(companyId: string, id: string, kind: PaperKind): Promise<StreamableFile> {
    const [paper] = await withCompany(this.db, companyId, async (tx) => {
      await requireVehicle(tx, companyId, id);
      return tx
        .select({ fileId: vehiclePapers.fileId })
        .from(vehiclePapers)
        .where(
          and(
            eq(vehiclePapers.companyId, companyId),
            eq(vehiclePapers.vehicleId, id),
            eq(vehiclePapers.kind, kind),
          ),
        );
    });
    return this.files.open(companyId, paper?.fileId);
  }

  /** Saves the parts of the form that are in other tables. */
  private async link(
    tx: Transaction,
    company: ActiveCompany,
    vehicleId: string,
    input: Pick<VehicleChanges, 'papers' | 'dayDriverId' | 'nightDriverId' | 'trackerId'>,
  ): Promise<void> {
    for (const kind of paperKind.enumValues) {
      const expiresOn = input.papers?.[kind];
      if (expiresOn !== undefined) {
        await savePaper(tx, { companyId: company.id, vehicleId, kind, expiresOn });
      }
    }
    const at = await currentTime(tx);
    const wanted = { day: input.dayDriverId, night: input.nightDriverId };
    await setDriversOfVehicle(tx, company, vehicleId, wanted, at);
    if (input.trackerId !== undefined) {
      await setTrackerOfVehicle(tx, company, vehicleId, input.trackerId, at);
    }
  }

  private papersExpiring(tx: Transaction): SQL {
    return exists(
      tx
        .select({ one: sql`1` })
        .from(vehiclePapers)
        .where(
          and(
            eq(vehiclePapers.vehicleId, vehicles.id),
            expiresSoon(vehiclePapers.expiresOn, this.timeZone),
          ),
        ),
    );
  }

  /** The vehicles with these IDs, by name. */
  private async read(
    tx: Transaction,
    company: ActiveCompany,
    ids: string[],
  ): Promise<FleetVehicle[]> {
    if (ids.length === 0) return [];
    const rows = await tx
      .select({
        vehicle: vehicles,
        depot: { id: depots.id, name: depots.name },
        status: vehicleStatus,
        tracker: {
          id: trackers.id,
          number: trackers.uniqueId,
          numberEnd: sql<string>`right(${trackers.uniqueId}, 4)`,
          lastSignalAt: trackers.lastSignalAt,
        },
        position: {
          at: telemetry.recordedAt,
          location: telemetry.location,
          speedKmh: telemetry.speedKmh,
        },
        maintenance: vehicleMaintenance,
        dayDriver,
        nightDriver,
      })
      .from(vehicles)
      .leftJoin(depots, eq(depots.id, vehicles.depotId))
      .leftJoin(vehicleMaintenance, on.maintenance)
      .leftJoin(trackerAssignments, on.trackerAssignment)
      .leftJoin(trackers, on.tracker)
      .leftJoin(vehicleLatestPositions, on.latestPosition)
      .leftJoin(telemetry, on.position)
      .leftJoin(dayAssignment, on.dayAssignment)
      .leftJoin(dayDriver, on.dayDriver)
      .leftJoin(nightAssignment, on.nightAssignment)
      .leftJoin(nightDriver, on.nightDriver)
      .where(and(eq(vehicles.companyId, company.id), inArray(vehicles.id, ids)))
      .orderBy(asc(vehicles.name), asc(vehicles.id));
    const papers = await tx
      .select({
        vehicleId: vehiclePapers.vehicleId,
        kind: vehiclePapers.kind,
        expiresOn: vehiclePapers.expiresOn,
        fileId: vehiclePapers.fileId,
        status: expiryStatus(vehiclePapers.expiresOn, this.timeZone),
      })
      .from(vehiclePapers)
      .where(inArray(vehiclePapers.vehicleId, ids));

    return rows.map(({ vehicle, depot, status, tracker, position, maintenance, ...row }) => ({
      id: vehicle.id,
      name: vehicle.name,
      plate: vehicle.plate,
      type: vehicle.type,
      model: vehicle.model,
      capacityTonnes: vehicle.capacityTonnes,
      depot,
      odometerKm: vehicle.odometerKm,
      nextServiceKm: vehicle.nextServiceKm,
      status,
      lastPosition:
        position?.location && position.speedKmh !== null
          ? {
              at: position.at.toISOString(),
              latitude: position.location.y,
              longitude: position.location.x,
              speedKmh: position.speedKmh,
            }
          : null,
      tracker: tracker && {
        id: tracker.id,
        lastSignalAt: tracker.lastSignalAt?.toISOString() ?? null,
        ...(mayEdit(company.role, 'fleet') && { number: tracker.number }),
        numberEnd: tracker.numberEnd,
      },
      maintenance: maintenance && {
        reason: maintenance.reason,
        expectedBackOn: maintenance.expectedBackOn,
        since: maintenance.startedAt.toISOString(),
      },
      dayDriver: toDriver(row.dayDriver),
      nightDriver: toDriver(row.nightDriver),
      papers: paperKind.enumValues.map((kind): Paper => {
        const paper = papers.find((each) => each.vehicleId === vehicle.id && each.kind === kind);
        return {
          kind,
          expiresOn: paper?.expiresOn ?? null,
          status: paper?.status ?? 'missing',
          hasFile: !!paper?.fileId,
        };
      }),
    }));
  }

  private async readOne(
    tx: Transaction,
    company: ActiveCompany,
    id: string,
  ): Promise<VehicleDetails> {
    await requireVehicle(tx, company.id, id);
    const [vehicle] = await this.read(tx, company, [id]);
    const ofVehicle = and(
      eq(telemetry.companyId, company.id),
      eq(telemetry.vehicleId, id),
      isNotNull(telemetry.location),
    );
    const [moved] = await tx
      .select({ at: telemetry.recordedAt })
      .from(telemetry)
      .where(and(ofVehicle, isMoving(telemetry.speedKmh)))
      .orderBy(desc(telemetry.recordedAt))
      .limit(1);
    // A parked phone drifts by some metres, so a step counts only when the vehicle moved.
    const byTime = sql`(order by ${telemetry.recordedAt})`;
    const steps = tx
      .select({
        metres: sql<number>`ST_Distance(${telemetry.location}::geography,
          lag(${telemetry.location}) over ${byTime}::geography)`.as('metres'),
        moving: sql<boolean>`${isMoving(telemetry.speedKmh)}
          or lag(${isMoving(telemetry.speedKmh)}) over ${byTime}`.as('moving'),
      })
      .from(telemetry)
      .where(and(ofVehicle, sql`${telemetry.recordedAt} >= ${startOfToday(this.timeZone)}`))
      .as('steps');
    const [{ metres }] = await tx
      .select({
        metres: sql<number>`coalesce(sum(${steps.metres}) filter (where ${steps.moving}), 0)`,
      })
      .from(steps);
    return {
      ...vehicle,
      lastMovedAt: moved?.at.toISOString() ?? null,
      distanceTodayKm: Math.round(metres / 100) / 10,
    };
  }
}

const NAMES: Record<VehicleType, { prefix: string; first: number }> = {
  truck: { prefix: 'TRK-', first: 1001 },
  coveredVan: { prefix: 'VAN-', first: 2001 },
};

const inUse = (companyId: string) =>
  and(eq(vehicles.companyId, companyId), isNull(vehicles.removedAt));

/** A plate also matches without its spaces and hyphens. */
const contains = (text: string) =>
  sql`(strpos(lower(concat_ws(' ', ${vehicles.name}, ${vehicles.plate}, ${dayDriver.name}, ${nightDriver.name})), lower(${text})) > 0
    or strpos(${samePlate(vehicles.plate)}, nullif(${samePlate(text)}, '')) > 0)`;

const toDriver = (driver: typeof drivers.$inferSelect | null): VehicleDriver | null =>
  driver && {
    id: driver.id,
    name: driver.name,
    photoUrl: photoUrl(driver),
    phoneNumber: driver.phoneNumber,
  };

async function requireVehicle(
  tx: Transaction,
  companyId: string,
  id: string,
  { evenRemoved = false } = {},
): Promise<VehicleRow> {
  const [row] = await tx
    .select()
    .from(vehicles)
    .where(and(eq(vehicles.companyId, companyId), eq(vehicles.id, id)));
  if (!row || (row.removedAt && !evenRemoved)) throw new NotFoundException('No such vehicle');
  return row;
}

/** For a change, which the person may only make in their own depot. */
async function requireOwnVehicle(
  tx: Transaction,
  company: ActiveCompany,
  id: string,
  found?: { evenRemoved: boolean },
): Promise<VehicleRow> {
  const vehicle = await requireVehicle(tx, company.id, id, found);
  requireOwnDepot(company, vehicle.depotId);
  return vehicle;
}

async function updateVehicle(tx: Transaction, id: string, values: Partial<VehicleRow>) {
  if (Object.values(values).every((value) => value === undefined)) return;
  await tx.update(vehicles).set(values).where(eq(vehicles.id, id));
}

/** Changes only the parts given, so a date and a scan can be saved apart. */
async function savePaper(tx: Transaction, paper: typeof vehiclePapers.$inferInsert) {
  const { expiresOn, fileId } = paper;
  await tx
    .insert(vehiclePapers)
    .values(paper)
    .onConflictDoUpdate({
      target: [vehiclePapers.vehicleId, vehiclePapers.kind],
      set: { expiresOn, fileId },
    });
}

async function refuseTakenName(tx: Transaction, companyId: string, name: string) {
  const taken = await tx.$count(
    vehicles,
    and(inUse(companyId), sql`lower(${vehicles.name}) = lower(${name})`),
  );
  if (taken) throw new CodedException(409, 'VEHICLE_NAME_TAKEN', 'Another vehicle has this ID');
}

async function refuseTakenPlate(tx: Transaction, companyId: string, plate: string, ownId?: string) {
  const [other] = await tx
    .select({ vehicleName: vehicles.name })
    .from(vehicles)
    .where(
      and(
        inUse(companyId),
        ownId ? ne(vehicles.id, ownId) : undefined,
        eq(samePlate(vehicles.plate), samePlate(plate)),
      ),
    );
  if (other) {
    throw new CodedException(409, 'VEHICLE_PLATE_TAKEN', 'Another vehicle has this plate', other);
  }
}

function refuseEarlyService(km: { odometerKm?: number | null; nextServiceKm?: number | null }) {
  const { odometerKm, nextServiceKm } = km;
  if (odometerKm == null || nextServiceKm == null || nextServiceKm >= odometerKm) return;
  throw new ValidationFailedException({
    nextServiceKm: [
      {
        code: 'MIN_VALUE',
        message: 'Must not be less than the odometer',
        params: { min: odometerKm },
      },
    ],
  });
}
