import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Depot, DepotDetails } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import {
  and,
  arrayContains,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import { CodedException } from '@/common/errors/coded.exception';
import { offsetOf } from '@/common/pagination/pagination';
import { DB, type Database } from '@/db/database';
import { changeFleet, currentTime } from '@/db/fleet-change';
import { depots, drivers, invitation, member, vehicles } from '@/db/schema';
import { withCompany, type Transaction } from '@/db/with-company';
import type { DepotChanges, DepotQuery, NewDepot } from './depot.schema';

type DepotRow = typeof depots.$inferSelect;

@Injectable()
export class DepotsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** By name. */
  list(companyId: string, query: DepotQuery): Promise<Page<DepotDetails>> {
    const { page, limit, q } = query;
    const found = and(inUse(companyId), q ? contains(q) : undefined);
    return withCompany(this.db, companyId, async (tx) => {
      const rows = await select(tx, found).limit(limit).offset(offsetOf(query));
      const total = await tx.$count(depots, found);
      return { data: rows.map(toDepot), pagination: { page, limit, total } };
    });
  }

  get(companyId: string, id: string): Promise<DepotDetails> {
    return withCompany(this.db, companyId, (tx) => read(tx, companyId, id));
  }

  create(companyId: string, { location, ...values }: NewDepot): Promise<DepotDetails> {
    return changeFleet(this.db, companyId, async (tx) => {
      await refuseTakenName(tx, companyId, values.name);
      const [{ id }] = await tx
        .insert(depots)
        .values({ companyId, ...values, location: toPoint(location) })
        .returning({ id: depots.id });
      return read(tx, companyId, id);
    });
  }

  update(companyId: string, id: string, changes: DepotChanges): Promise<DepotDetails> {
    const { location, ...values } = changes;
    return changeFleet(this.db, companyId, async (tx) => {
      await requireDepot(tx, companyId, id);
      if (values.name) await refuseTakenName(tx, companyId, values.name, id);
      await updateDepot(tx, id, { ...values, location: location && toPoint(location) });
      return read(tx, companyId, id);
    });
  }

  /** Only when nothing belongs to it. A driver must have a depot, and a person's limits their changes. */
  async remove(companyId: string, id: string): Promise<void> {
    await changeFleet(this.db, companyId, async (tx) => {
      const { vehicleCount, driverCount } = await read(tx, companyId, id);
      const memberCount = await countMembers(tx, companyId, id);
      if (vehicleCount || driverCount || memberCount) {
        throw new CodedException(409, 'DEPOT_IN_USE', 'Something belongs to this depot', {
          vehicleCount,
          driverCount,
          memberCount,
        });
      }
      await updateDepot(tx, id, { removedAt: await currentTime(tx) });
    });
  }

  /** Undoes remove(). */
  restore(companyId: string, id: string): Promise<DepotDetails> {
    return changeFleet(this.db, companyId, async (tx) => {
      const { removedAt, name } = await requireDepot(tx, companyId, id, { evenRemoved: true });
      if (removedAt) {
        await refuseTakenName(tx, companyId, name);
        await updateDepot(tx, id, { removedAt: null });
      }
      return read(tx, companyId, id);
    });
  }
}

/** For a request that names a depot. Finds nothing for another company's or a removed one. */
export async function requireDepot(
  tx: Transaction,
  companyId: string,
  id: string,
  { evenRemoved = false } = {},
): Promise<DepotRow> {
  const [row] = await tx
    .select()
    .from(depots)
    .where(and(eq(depots.companyId, companyId), eq(depots.id, id)));
  if (!row || (row.removedAt && !evenRemoved)) throw noSuchDepot();
  return row;
}

/** The names of depots, by name. Also of removed ones, which an expired invitation can have. */
export const depotsNamed = (tx: Transaction, companyId: string, ids: string[]): Promise<Depot[]> =>
  tx
    .select({ id: depots.id, name: depots.name })
    .from(depots)
    .where(and(eq(depots.companyId, companyId), inArray(depots.id, ids)))
    .orderBy(asc(depots.name), asc(depots.id));

/** For restoring a vehicle, driver or user, which must not return to a depot that nobody can see. */
export async function refuseRemovedDepot(
  tx: Transaction,
  companyId: string,
  id: string,
): Promise<void> {
  const { removedAt, name } = await requireDepot(tx, companyId, id, { evenRemoved: true });
  if (removedAt) {
    throw new CodedException(409, 'DEPOT_REMOVED', 'Its depot was removed', { depotName: name });
  }
}

/**
 * The people set to the depot, and those with an invitation that can still be accepted.
 * Suspended people count, because they can return.
 */
async function countMembers(tx: Transaction, companyId: string, id: string): Promise<number> {
  const members = await tx.$count(
    member,
    and(
      eq(member.organizationId, companyId),
      arrayContains(member.depotIds, [id]),
      isNull(member.removedAt),
    ),
  );
  const invited = await tx.$count(
    invitation,
    and(
      eq(invitation.organizationId, companyId),
      arrayContains(invitation.depotIds, [id]),
      eq(invitation.status, 'pending'),
      gt(invitation.expiresAt, new Date()),
    ),
  );
  return members + invited;
}

async function read(tx: Transaction, companyId: string, id: string): Promise<DepotDetails> {
  const [row] = await select(tx, and(inUse(companyId), eq(depots.id, id)));
  if (!row) throw noSuchDepot();
  return toDepot(row);
}

function select(tx: Transaction, where: SQL | undefined) {
  const vehiclesOf = tx
    .select({ depotId: vehicles.depotId, total: count().as('vehicle_total') })
    .from(vehicles)
    .where(isNull(vehicles.removedAt))
    .groupBy(vehicles.depotId)
    .as('vehicles_of');
  const driversOf = tx
    .select({ depotId: drivers.depotId, total: count().as('driver_total') })
    .from(drivers)
    .where(isNull(drivers.removedAt))
    .groupBy(drivers.depotId)
    .as('drivers_of');
  return tx
    .select({ depot: depots, vehicleCount: vehiclesOf.total, driverCount: driversOf.total })
    .from(depots)
    .leftJoin(vehiclesOf, eq(vehiclesOf.depotId, depots.id))
    .leftJoin(driversOf, eq(driversOf.depotId, depots.id))
    .where(where)
    .orderBy(asc(depots.name), asc(depots.id));
}

const inUse = (companyId: string) => and(eq(depots.companyId, companyId), isNull(depots.removedAt));

const contains = (text: string) =>
  sql`strpos(lower(concat_ws(' ', ${depots.name}, ${depots.address})), lower(${text})) > 0`;

const toPoint = ({ latitude, longitude }: DepotDetails['location']) => ({
  x: longitude,
  y: latitude,
});

type SelectedDepot = Awaited<ReturnType<typeof select>>[number];

const toDepot = ({ depot, vehicleCount, driverCount }: SelectedDepot): DepotDetails => ({
  id: depot.id,
  name: depot.name,
  address: depot.address,
  location: { latitude: depot.location.y, longitude: depot.location.x },
  vehicleCount: vehicleCount ?? 0,
  driverCount: driverCount ?? 0,
});

async function updateDepot(tx: Transaction, id: string, values: Partial<DepotRow>) {
  await tx.update(depots).set(values).where(eq(depots.id, id));
}

async function refuseTakenName(tx: Transaction, companyId: string, name: string, ownId?: string) {
  const taken = await tx.$count(
    depots,
    and(
      inUse(companyId),
      sql`lower(${depots.name}) = lower(${name})`,
      ownId ? ne(depots.id, ownId) : undefined,
    ),
  );
  if (taken) throw new CodedException(409, 'DEPOT_NAME_TAKEN', 'Another depot has this name');
}

const noSuchDepot = () => new NotFoundException('No such depot');
