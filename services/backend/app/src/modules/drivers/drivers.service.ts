import { Inject, Injectable, NotFoundException, type StreamableFile } from '@nestjs/common';
import type { Driver, DriverDuty, DriverList, DriverVehicle } from '@tracker/types/drivers';
import type { Page } from '@tracker/types/pagination';
import { and, asc, count, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { CodedException } from '@/common/errors/coded.exception';
import { offsetOf, type PageRequest } from '@/common/pagination/pagination';
import { CONFIG, type AppConfig } from '@/config/config';
import { countWhere } from '@/db/count-where';
import { DB, type Database } from '@/db/database';
import { expiresSoon, expiryStatus } from '@/db/expiry';
import { changeFleet, currentTime } from '@/db/fleet-change';
import { depots, driverAssignments, drivers, phoneDigits, vehicles } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import type { ActiveCompany } from '../company/memberships';
import { requireOwnDepot } from '../company/own-depot';
import { refuseRemovedDepot, requireDepot } from '../depots/depots.service';
import { FilesService } from '../files/files.service';
import { reassignDrivers, setDayVehicleOfDriver, unassignDrivers } from './driver-links';
import type { DriverChanges, DriverQuery, NewDriver } from './driver.schema';
import { photoUrl } from './photo-url';

type DriverRow = typeof drivers.$inferSelect;

@Injectable()
export class DriversService {
  private readonly timeZone: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) config: AppConfig,
    private readonly files: FilesService,
  ) {
    this.timeZone = config.timeZone;
  }

  /** By name. `show` chooses the tab, which the counts leave out. */
  list(companyId: string, query: DriverQuery): Promise<DriverList> {
    const { page, limit, q, depotId: depotIds, show } = query;
    const found = and(
      inUse(companyId),
      depotIds && inArray(drivers.depotId, depotIds),
      q ? contains(q) : undefined,
    );
    const tabs = {
      onDuty: eq(duty, 'onDuty'),
      free: eq(duty, 'free'),
      onLeave: eq(duty, 'onLeave'),
      absent: eq(duty, 'absent'),
      licenseExpiring: expiresSoon(drivers.licenseExpiresOn, this.timeZone),
    };
    const tab = show && tabs[show];
    return withCompany(this.db, companyId, async (tx) => {
      const rows = await this.select(tx, and(found, tab)).limit(limit).offset(offsetOf(query));
      const [{ total, ...counts }] = await tx
        .select({
          total: countWhere(tab),
          all: count(),
          onDuty: countWhere(tabs.onDuty),
          free: countWhere(tabs.free),
          onLeave: countWhere(tabs.onLeave),
          absent: countWhere(tabs.absent),
          licenseExpiring: countWhere(tabs.licenseExpiring),
        })
        .from(drivers)
        .leftJoin(driverAssignments, currentAssignment)
        .leftJoin(vehicles, eq(vehicles.id, driverAssignments.vehicleId))
        .where(found);
      return { data: rows.map(toDriver), pagination: { page, limit, total }, counts };
    });
  }

  get(companyId: string, id: string): Promise<Driver> {
    return withCompany(this.db, companyId, (tx) => this.read(tx, companyId, id));
  }

  create(company: ActiveCompany, { dayVehicleId, ...values }: NewDriver): Promise<Driver> {
    const { id: companyId } = company;
    return changeFleet(this.db, companyId, async (tx) => {
      requireOwnDepot(company, values.depotId);
      await requireDepot(tx, companyId, values.depotId);
      await refuseTakenPhone(tx, companyId, values.phoneNumber);
      const [{ id }] = await tx
        .insert(drivers)
        .values({ companyId, ...values })
        .returning({ id: drivers.id });
      if (dayVehicleId) {
        await setDayVehicleOfDriver(tx, company, id, dayVehicleId, await currentTime(tx));
      }
      return this.read(tx, companyId, id);
    });
  }

  update(company: ActiveCompany, id: string, changes: DriverChanges): Promise<Driver> {
    const { id: companyId } = company;
    const { dayVehicleId, ...values } = changes;
    return changeFleet(this.db, companyId, async (tx) => {
      requireOwnDepot(company, (await requireDriver(tx, companyId, id)).depotId);
      if (values.depotId) {
        requireOwnDepot(company, values.depotId);
        await requireDepot(tx, companyId, values.depotId);
      }
      if (values.phoneNumber) await refuseTakenPhone(tx, companyId, values.phoneNumber, id);
      await updateDriver(tx, id, values);
      const at = await currentTime(tx);
      if (values.away) await unassignDrivers(tx, { driverId: id }, at);
      if (dayVehicleId !== undefined) {
        await setDayVehicleOfDriver(tx, company, id, dayVehicleId, at);
      }
      return this.read(tx, companyId, id);
    });
  }

  async remove(company: ActiveCompany, id: string): Promise<void> {
    const { id: companyId } = company;
    await changeFleet(this.db, companyId, async (tx) => {
      requireOwnDepot(company, (await requireDriver(tx, companyId, id)).depotId);
      const removedAt = await currentTime(tx);
      await unassignDrivers(tx, { driverId: id }, removedAt);
      await updateDriver(tx, id, { removedAt });
    });
  }

  /** Undoes remove(). The driver gets their vehicle back unless it has another driver now. */
  restore(company: ActiveCompany, id: string): Promise<Driver> {
    const { id: companyId } = company;
    return changeFleet(this.db, companyId, async (tx) => {
      const { removedAt, phoneNumber, depotId } = await requireDriver(tx, companyId, id, {
        evenRemoved: true,
      });
      requireOwnDepot(company, depotId);
      if (removedAt) {
        await refuseTakenPhone(tx, companyId, phoneNumber, id);
        await refuseRemovedDepot(tx, companyId, depotId);
        await updateDriver(tx, id, { removedAt: null });
        await reassignDrivers(tx, { driverId: id }, removedAt);
      }
      return this.read(tx, companyId, id);
    });
  }

  /** The vehicles the driver had, newest first. */
  vehicles(companyId: string, id: string, request: PageRequest): Promise<Page<DriverVehicle>> {
    return withCompany(this.db, companyId, async (tx) => {
      await requireDriver(tx, companyId, id);
      const ofDriver = and(
        eq(driverAssignments.companyId, companyId),
        eq(driverAssignments.driverId, id),
      );
      const rows = await tx
        .select({
          vehicle: { id: vehicles.id, name: vehicles.name },
          shift: driverAssignments.shift,
          from: driverAssignments.startsAt,
          until: driverAssignments.endsAt,
        })
        .from(driverAssignments)
        .innerJoin(vehicles, eq(vehicles.id, driverAssignments.vehicleId))
        .where(ofDriver)
        .orderBy(desc(driverAssignments.startsAt), asc(driverAssignments.id))
        .limit(request.limit)
        .offset(offsetOf(request));
      const data = rows.map(({ from, until, ...row }) => ({
        ...row,
        from: from.toISOString(),
        until: until?.toISOString() ?? null,
      }));
      const total = await tx.$count(driverAssignments, ofDriver);
      return { data, pagination: { ...request, total } };
    });
  }

  async setPhoto(company: ActiveCompany, id: string, bytes: Buffer): Promise<Driver> {
    const { id: companyId } = company;
    const check = async (tx: Transaction) =>
      requireOwnDepot(company, (await requireDriver(tx, companyId, id)).depotId);
    // Checked before anything is stored, and again when it is saved.
    await withCompany(this.db, companyId, check);
    return this.files.save(companyId, bytes, 'photo', async (tx, photoFileId) => {
      await check(tx);
      await updateDriver(tx, id, { photoFileId });
      return this.read(tx, companyId, id);
    });
  }

  removePhoto(company: ActiveCompany, id: string): Promise<void> {
    const { id: companyId } = company;
    return withCompany(this.db, companyId, async (tx) => {
      requireOwnDepot(company, (await requireDriver(tx, companyId, id)).depotId);
      await updateDriver(tx, id, { photoFileId: null });
    });
  }

  /** Also for a removed driver, because the history of a vehicle shows them. */
  async openPhoto(companyId: string, id: string): Promise<StreamableFile> {
    const { photoFileId } = await withCompany(this.db, companyId, (tx) =>
      requireDriver(tx, companyId, id, { evenRemoved: true }),
    );
    return this.files.open(companyId, photoFileId);
  }

  private async read(tx: Transaction, companyId: string, id: string): Promise<Driver> {
    const [row] = await this.select(tx, and(inUse(companyId), eq(drivers.id, id)));
    if (!row) throw noSuchDriver();
    return toDriver(row);
  }

  private select(tx: Transaction, where: SQL | undefined) {
    return tx
      .select({
        driver: drivers,
        depot: { id: depots.id, name: depots.name },
        licenseStatus: expiryStatus(drivers.licenseExpiresOn, this.timeZone),
        duty,
        shift: driverAssignments.shift,
        vehicle: { id: vehicles.id, name: vehicles.name },
      })
      .from(drivers)
      .innerJoin(depots, eq(depots.id, drivers.depotId))
      .leftJoin(driverAssignments, currentAssignment)
      .leftJoin(vehicles, eq(vehicles.id, driverAssignments.vehicleId))
      .where(where)
      .orderBy(asc(drivers.name), asc(drivers.id));
  }
}

const currentAssignment = and(
  eq(driverAssignments.driverId, drivers.id),
  eq(driverAssignments.companyId, drivers.companyId),
  isNull(driverAssignments.endsAt),
);

/** Worked out in the query, so that filters and counts use the same rule as the rows. */
const duty = sql<DriverDuty>`case
  when ${drivers.away} is not null then ${drivers.away}::text
  when ${driverAssignments.id} is not null then 'onDuty'
  else 'free' end`;

const inUse = (companyId: string) =>
  and(eq(drivers.companyId, companyId), isNull(drivers.removedAt));

const contains = (text: string) =>
  sql`strpos(lower(concat_ws(' ', ${drivers.name}, ${drivers.phoneNumber}, ${vehicles.name})), lower(${text})) > 0`;

type SelectedDriver = Awaited<ReturnType<DriversService['select']>>[number];

function toDriver({ driver, depot, licenseStatus, duty, shift, vehicle }: SelectedDriver): Driver {
  return {
    id: driver.id,
    name: driver.name,
    phoneNumber: driver.phoneNumber,
    emergencyContact: driver.emergencyContact,
    depot,
    license: {
      type: driver.licenseType,
      number: driver.licenseNumber,
      expiresOn: driver.licenseExpiresOn,
      // The date is required, so there is always a status.
      status: licenseStatus!,
    },
    photoUrl: photoUrl(driver),
    duty,
    assignment: vehicle && shift && { vehicle, shift },
  };
}

async function requireDriver(
  tx: Transaction,
  companyId: string,
  id: string,
  { evenRemoved = false } = {},
): Promise<DriverRow> {
  const [row] = await tx
    .select()
    .from(drivers)
    .where(and(eq(drivers.companyId, companyId), eq(drivers.id, id)));
  if (!row || (row.removedAt && !evenRemoved)) throw noSuchDriver();
  return row;
}

async function updateDriver(tx: Transaction, id: string, values: Partial<DriverRow>) {
  if (Object.values(values).every((value) => value === undefined)) return;
  await tx.update(drivers).set(values).where(eq(drivers.id, id));
}

async function refuseTakenPhone(
  tx: Transaction,
  companyId: string,
  phoneNumber: string,
  ownId?: string,
): Promise<void> {
  const [other] = await tx
    .select({ driverName: drivers.name })
    .from(drivers)
    .where(
      and(
        inUse(companyId),
        ownId ? ne(drivers.id, ownId) : undefined,
        eq(phoneDigits(drivers.phoneNumber), phoneDigits(phoneNumber)),
      ),
    );
  if (other) {
    throw new CodedException(409, 'DRIVER_PHONE_TAKEN', 'Another driver has this number', other);
  }
}

const noSuchDriver = () => new NotFoundException('No such driver');
