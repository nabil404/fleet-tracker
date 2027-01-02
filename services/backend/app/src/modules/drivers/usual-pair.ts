import { NotFoundException } from '@nestjs/common';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { drivers, vehicles } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import type { ActiveCompany } from '../company/memberships';
import { requireOwnDepot } from '../company/own-depot';

// The usual driver of a vehicle is only filled in for a new trip, so a driver can be the usual
// one of several vehicles. Use these inside changeFleet() only.

/** Both the vehicle, which the caller checks, and the driver must be in the person's own depots. */
export async function setUsualDriver(
  tx: Transaction,
  company: ActiveCompany,
  vehicleId: string,
  driverId: string | null,
): Promise<void> {
  const [vehicle] = await tx.select().from(vehicles).where(eq(vehicles.id, vehicleId));
  if (vehicle.usualDriverId === driverId) return;
  if (driverId) {
    const [driver] = await tx
      .select({ depotId: drivers.depotId })
      .from(drivers)
      .where(
        and(eq(drivers.companyId, company.id), eq(drivers.id, driverId), isNull(drivers.removedAt)),
      );
    if (!driver) throw new NotFoundException('No such driver');
    requireOwnDepot(company, driver.depotId);
  }
  await tx.update(vehicles).set({ usualDriverId: driverId }).where(eq(vehicles.id, vehicleId));
}

/** Makes it the only vehicle the driver is the usual one of. Null leaves them none. */
export async function setUsualVehicle(
  tx: Transaction,
  company: ActiveCompany,
  driverId: string,
  vehicleId: string | null,
): Promise<void> {
  const inUse = and(eq(vehicles.companyId, company.id), isNull(vehicles.removedAt));
  if (vehicleId) {
    const [vehicle] = await tx
      .select({ depotId: vehicles.depotId, usualDriverId: vehicles.usualDriverId })
      .from(vehicles)
      .where(and(inUse, eq(vehicles.id, vehicleId)));
    if (!vehicle) throw new NotFoundException('No such vehicle');
    if (vehicle.usualDriverId !== driverId) {
      requireOwnDepot(company, vehicle.depotId);
      await tx.update(vehicles).set({ usualDriverId: driverId }).where(eq(vehicles.id, vehicleId));
    }
  }
  await tx
    .update(vehicles)
    .set({ usualDriverId: null })
    .where(
      and(
        inUse,
        eq(vehicles.usualDriverId, driverId),
        vehicleId ? ne(vehicles.id, vehicleId) : undefined,
      ),
    );
}
