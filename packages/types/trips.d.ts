import type { Vehicle } from './trackers';
import type { VehicleDriver } from './vehicles';

/** A trip that has not ended. Times are ISO, in UTC. */
export type Trip = {
  id: string;
  /** `scheduled` has not left yet. */
  stage: 'onTheRoad' | 'scheduled';
  /** The first and last stop. */
  from: string;
  to: string;
  /** When it should leave the first stop, and reach the last one. */
  departsAt: string;
  dueAt: string;
};

/** `driver` is null when the trip still needs one, also after its driver was removed. */
export type TripOfVehicle = Trip & { driver: VehicleDriver | null };
export type TripOfDriver = Trip & { vehicle: Vehicle };

/** A trip at any stage, in the list of its vehicle or its driver. */
export type ListedTrip = Omit<Trip, 'stage'> & {
  stage: Trip['stage'] | 'ended';
  startedAt: string | null;
  endedAt: string | null;
  /** So far, or in all. Null before it leaves, and when no position is known. */
  distanceKm: number | null;
};

/** A trip that has left, in the history of its vehicle and its driver. */
export type DrivenTrip = Pick<Trip, 'id' | 'from' | 'to'> & {
  startedAt: string;
  drivingNow: boolean;
};
