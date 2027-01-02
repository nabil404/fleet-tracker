import type { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-error';

/** The first part of every query's key. */
export const TRACKERS = 'trackers';
export const VEHICLES = 'vehicles';
export const DRIVERS = 'drivers';
export const DEPOTS = 'depots';
export const USERS = 'users';

/** Rows in one page of a list. */
export const LIST_SIZE = 10;
/** Rows that Show More adds. */
export const MORE_SIZE = 20;

/** Asking again does not help when the API refused. */
export const retry = (failures: number, error: Error): boolean =>
  failures < 2 && !(error instanceof ApiError && error.status < 500);

/** One change shows on several pages. A new driver on a vehicle also changes the drivers. */
export function refreshFleet(queryClient: QueryClient): void {
  for (const key of [TRACKERS, VEHICLES, DRIVERS, DEPOTS, USERS]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}
