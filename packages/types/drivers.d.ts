import type { Depot } from './depots';
import type { Page } from './pagination';
import type { Vehicle } from './trackers';
import type { DrivenTrip, ListedTrip, TripOfDriver } from './trips';

export type LicenseType = 'light' | 'medium' | 'heavy';
/** `expiring` is within 30 days. */
export type ExpiryStatus = 'valid' | 'expiring' | 'expired';
/** Why a driver cannot drive. It lasts until someone changes it. */
export type DriverAway = 'onLeave' | 'absent';
/** `onTheRoad` drives a trip now, and `free` does not. */
export type DriverDuty = 'onTheRoad' | 'free' | DriverAway;

export type Driver = {
  id: string;
  name: string;
  phoneNumber: string;
  emergencyContact: string | null;
  depot: Depot;
  /** `expiresOn` is a date, such as 2027-05-31. */
  license: { type: LicenseType; number: string; expiresOn: string; status: ExpiryStatus };
  /** At this site. It changes with the photo, so a browser may keep the picture. */
  photoUrl: string | null;
  duty: DriverDuty;
  /** The first by name, when they are the usual driver of several. */
  usualVehicle: Vehicle | null;
  /** The one on the road now, or else the next one. */
  trip: TripOfDriver | null;
  /** How many trips have not ended. */
  openTrips: number;
  /** When the next trip leaves, if that is today. */
  nextTripToday: string | null;
};

/** GET /api/v1/drivers */
export type DriverList = Page<Driver> & {
  /** For the tabs: how many drivers match the search and depot, whichever tab is open. */
  counts: Record<DriverDuty | 'all' | 'licenseExpiring', number>;
};

/** GET /api/v1/drivers/:id/trips has a Page of these. */
export type DriverTrip = ListedTrip & { vehicle: Vehicle };

/** GET /api/v1/drivers/:id/vehicles has a Page of these. */
export type DriverVehicle = DrivenTrip & { vehicle: Vehicle };
