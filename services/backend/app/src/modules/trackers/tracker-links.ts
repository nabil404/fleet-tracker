import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq, exists, gt, isNull, ne, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { CodedException } from '@/common/errors/coded.exception';
import { trackerAssignments, trackers, vehicles } from '@/db/schema';
import type { Transaction } from '@/db/with-company';
import type { ActiveCompany } from '../company/memberships';
import { requireOwnDepot } from '../company/own-depot';

// Use these inside changeFleet() only.

/** Joins a tracker to the vehicle it is on now. */
export const currentTrackerLink = and(
  eq(trackerAssignments.trackerId, trackers.id),
  eq(trackerAssignments.companyId, trackers.companyId),
  isNull(trackerAssignments.endsAt),
);

type Side = { trackerId: string } | { vehicleId: string };

const ofSide = (side: Side) =>
  'trackerId' in side
    ? eq(trackerAssignments.trackerId, side.trackerId)
    : eq(trackerAssignments.vehicleId, side.vehicleId);

/** Takes a tracker off its vehicle, or a vehicle's tracker off it. */
export const unlinkTracker = (tx: Transaction, side: Side, endsAt: Date) =>
  tx
    .update(trackerAssignments)
    .set({ endsAt })
    .where(and(ofSide(side), isNull(trackerAssignments.endsAt)));

/** Puts a tracker that is on no vehicle on one that has no tracker, in the person's own depot. */
export async function linkTracker(
  tx: Transaction,
  company: ActiveCompany,
  trackerId: string,
  vehicleId: string,
  startsAt: Date,
): Promise<void> {
  const { id: companyId } = company;
  const [vehicle] = await tx
    .select({ depotId: vehicles.depotId })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.companyId, companyId),
        eq(vehicles.id, vehicleId),
        isNull(vehicles.removedAt),
      ),
    );
  if (!vehicle) throw new NotFoundException('No such vehicle');
  requireOwnDepot(company, vehicle.depotId);
  const taken = await tx.$count(
    trackerAssignments,
    and(eq(trackerAssignments.vehicleId, vehicleId), isNull(trackerAssignments.endsAt)),
  );
  if (taken) {
    throw new CodedException(409, 'VEHICLE_HAS_TRACKER', 'Another tracker is on this vehicle');
  }
  await tx.insert(trackerAssignments).values({ companyId, trackerId, vehicleId, startsAt });
}

/** Gives the vehicle this tracker instead of the one it has, or none. */
export async function setTrackerOfVehicle(
  tx: Transaction,
  company: ActiveCompany,
  vehicleId: string,
  trackerId: string | null,
  at: Date,
): Promise<void> {
  const [current] = await tx
    .select({ trackerId: trackerAssignments.trackerId })
    .from(trackerAssignments)
    .where(and(eq(trackerAssignments.vehicleId, vehicleId), isNull(trackerAssignments.endsAt)));
  if ((current?.trackerId ?? null) === trackerId) return;
  await unlinkTracker(tx, { vehicleId }, at);
  if (!trackerId) return;
  const [tracker] = await tx
    .select({ faulty: trackers.faulty, vehicleId: trackerAssignments.vehicleId })
    .from(trackers)
    .leftJoin(trackerAssignments, currentTrackerLink)
    .where(
      and(
        eq(trackers.companyId, company.id),
        eq(trackers.id, trackerId),
        isNull(trackers.removedAt),
      ),
    );
  if (!tracker) throw new NotFoundException('No such tracker');
  if (tracker.faulty || tracker.vehicleId) throw new ConflictException('The tracker is not free');
  await linkTracker(tx, company, trackerId, vehicleId, at);
}

/**
 * Undoes the unlinking that came with a removal. The tracker stays without a vehicle when
 * either was removed, or had another partner since.
 */
export async function relinkTracker(tx: Transaction, side: Side, endedAt: Date): Promise<void> {
  const later = alias(trackerAssignments, 'later');
  await tx
    .update(trackerAssignments)
    .set({ endsAt: null })
    .where(
      and(
        ofSide(side),
        eq(trackerAssignments.endsAt, endedAt),
        exists(
          tx
            .select({ one: sql`1` })
            .from(vehicles)
            .where(and(eq(vehicles.id, trackerAssignments.vehicleId), isNull(vehicles.removedAt))),
        ),
        exists(
          tx
            .select({ one: sql`1` })
            .from(trackers)
            .where(and(eq(trackers.id, trackerAssignments.trackerId), isNull(trackers.removedAt))),
        ),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(later)
            .where(
              and(
                ne(later.id, trackerAssignments.id),
                or(
                  eq(later.vehicleId, trackerAssignments.vehicleId),
                  eq(later.trackerId, trackerAssignments.trackerId),
                ),
                or(isNull(later.endsAt), gt(later.endsAt, endedAt)),
              ),
            ),
        ),
      ),
    );
}
