import { NotFoundException } from '@nestjs/common';
import type { Shift } from '@tracker/types/drivers';
import { and, eq, exists, gt, isNull, ne, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { CodedException } from '@/common/errors/coded.exception';
import { driverAssignments, drivers, vehicleMaintenance, vehicles } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import type { ActiveCompany } from '../company/memberships';
import { requireOwnDepot } from '../company/own-depot';

// Use these inside changeFleet() only.

type Side = { driverId: string } | { vehicleId: string };

const ofSide = (side: Side) =>
  'driverId' in side
    ? eq(driverAssignments.driverId, side.driverId)
    : eq(driverAssignments.vehicleId, side.vehicleId);

/** Takes a driver off their vehicle, or every driver off a vehicle. */
export const unassignDrivers = (tx: Transaction, side: Side, endsAt: Date) =>
  tx
    .update(driverAssignments)
    .set({ endsAt })
    .where(and(ofSide(side), isNull(driverAssignments.endsAt)));

/** Changes who drives the vehicle on the shifts given. Null leaves a shift without a driver. */
export async function setDriversOfVehicle(
  tx: Transaction,
  company: ActiveCompany,
  vehicleId: string,
  wanted: Partial<Record<Shift, string | null>>,
  at: Date,
): Promise<void> {
  const current = await tx
    .select()
    .from(driverAssignments)
    .where(and(ofSide({ vehicleId }), isNull(driverAssignments.endsAt)));
  const changes = (['day', 'night'] as const).flatMap((shift) => {
    const assignment = current.find((each) => each.shift === shift);
    const driverId = wanted[shift];
    if (driverId === undefined || driverId === (assignment?.driverId ?? null)) return [];
    return [{ shift, driverId, assignment }];
  });
  // First free both shifts, so that two drivers can swap.
  for (const { assignment } of changes) {
    if (assignment) await end(tx, assignment.id, at);
  }
  for (const { shift, driverId } of changes) {
    if (driverId) await start(tx, company, { vehicleId, driverId, shift, startsAt: at });
  }
}

/** Moves the driver to a vehicle on the day shift, or takes them off it. */
export async function setDayVehicleOfDriver(
  tx: Transaction,
  company: ActiveCompany,
  driverId: string,
  vehicleId: string | null,
  at: Date,
): Promise<void> {
  const [current] = await tx
    .select()
    .from(driverAssignments)
    .where(
      and(
        ofSide({ driverId }),
        eq(driverAssignments.shift, 'day'),
        isNull(driverAssignments.endsAt),
      ),
    );
  if ((current?.vehicleId ?? null) === vehicleId) return;
  if (current) await end(tx, current.id, at);
  if (vehicleId) {
    await start(tx, company, { vehicleId, driverId, shift: 'day', startsAt: at });
  }
}

/**
 * Undoes the assignments that a removal ended. Leaves out one whose driver or vehicle is
 * removed or not available, or had another partner since.
 */
export async function reassignDrivers(tx: Transaction, side: Side, endedAt: Date): Promise<void> {
  const later = alias(driverAssignments, 'later');
  const one = { one: sql`1` };
  await tx
    .update(driverAssignments)
    .set({ endsAt: null })
    .where(
      and(
        ofSide(side),
        eq(driverAssignments.endsAt, endedAt),
        exists(
          tx
            .select(one)
            .from(vehicles)
            .where(and(eq(vehicles.id, driverAssignments.vehicleId), isNull(vehicles.removedAt))),
        ),
        notExists(
          tx
            .select(one)
            .from(vehicleMaintenance)
            .where(
              and(
                eq(vehicleMaintenance.vehicleId, driverAssignments.vehicleId),
                isNull(vehicleMaintenance.endedAt),
              ),
            ),
        ),
        exists(
          tx
            .select(one)
            .from(drivers)
            .where(
              and(
                eq(drivers.id, driverAssignments.driverId),
                isNull(drivers.removedAt),
                isNull(drivers.away),
              ),
            ),
        ),
        notExists(
          tx
            .select(one)
            .from(later)
            .where(
              and(
                ne(later.id, driverAssignments.id),
                or(
                  eq(later.driverId, driverAssignments.driverId),
                  and(
                    eq(later.vehicleId, driverAssignments.vehicleId),
                    eq(later.shift, driverAssignments.shift),
                  ),
                ),
                or(isNull(later.endsAt), gt(later.endsAt, endedAt)),
              ),
            ),
        ),
      ),
    );
}

const end = (tx: Transaction, id: string, endsAt: Date) =>
  tx.update(driverAssignments).set({ endsAt }).where(eq(driverAssignments.id, id));

/** Both the vehicle and the driver must be in the person's own depot. */
async function start(
  tx: Transaction,
  company: ActiveCompany,
  assignment: { vehicleId: string; driverId: string; shift: Shift; startsAt: Date },
): Promise<void> {
  const { id: companyId } = company;
  const { vehicleId, driverId, shift } = assignment;
  const [vehicle] = await tx
    .select({ depotId: vehicles.depotId, maintenanceId: vehicleMaintenance.id })
    .from(vehicles)
    .leftJoin(
      vehicleMaintenance,
      and(eq(vehicleMaintenance.vehicleId, vehicles.id), isNull(vehicleMaintenance.endedAt)),
    )
    .where(
      and(
        eq(vehicles.companyId, companyId),
        eq(vehicles.id, vehicleId),
        isNull(vehicles.removedAt),
      ),
    );
  if (!vehicle) throw new NotFoundException('No such vehicle');
  requireOwnDepot(company, vehicle.depotId);
  if (vehicle.maintenanceId) throw inMaintenance();

  const [driver] = await tx
    .select({ depotId: drivers.depotId, away: drivers.away })
    .from(drivers)
    .where(
      and(eq(drivers.companyId, companyId), eq(drivers.id, driverId), isNull(drivers.removedAt)),
    );
  if (!driver) throw new NotFoundException('No such driver');
  requireOwnDepot(company, driver.depotId);
  if (driver.away) throw new CodedException(409, 'DRIVER_AWAY', 'The driver is not available');

  const taken = await tx
    .select({
      driverId: driverAssignments.driverId,
      driverName: drivers.name,
      vehicleName: vehicles.name,
    })
    .from(driverAssignments)
    .innerJoin(drivers, eq(drivers.id, driverAssignments.driverId))
    .innerJoin(vehicles, eq(vehicles.id, driverAssignments.vehicleId))
    .where(
      and(
        isNull(driverAssignments.endsAt),
        or(ofSide({ driverId }), and(ofSide({ vehicleId }), eq(driverAssignments.shift, shift))),
      ),
    );
  const elsewhere = taken.find((each) => each.driverId === driverId);
  if (elsewhere) {
    const { vehicleName } = elsewhere;
    throw new CodedException(409, 'DRIVER_HAS_VEHICLE', 'The driver has a vehicle', {
      vehicleName,
    });
  }
  if (taken.length > 0) {
    const { driverName } = taken[0];
    throw new CodedException(409, 'VEHICLE_HAS_DRIVER', 'The vehicle has a driver on this shift', {
      driverName,
    });
  }
  await tx.insert(driverAssignments).values({ companyId, ...assignment });
}

export const inMaintenance = () =>
  new CodedException(409, 'VEHICLE_IN_MAINTENANCE', 'The vehicle is in maintenance');
