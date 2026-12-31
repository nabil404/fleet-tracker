import type { Depot } from './depots';
import type { Page } from './pagination';
import type { Vehicle } from './trackers';

export type LicenseType = 'light' | 'medium' | 'heavy';
export type Shift = 'day' | 'night';
/** `expiring` is within 30 days. */
export type ExpiryStatus = 'valid' | 'expiring' | 'expired';
/** Why a driver cannot drive. It lasts until someone changes it. */
export type DriverAway = 'onLeave' | 'absent';
/** `onDuty` has a vehicle now, and `free` has none. */
export type DriverDuty = 'onDuty' | 'free' | DriverAway;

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
  assignment: { vehicle: Vehicle; shift: Shift } | null;
};

/** GET /api/v1/drivers */
export type DriverList = Page<Driver> & {
  /** For the tabs: how many drivers match the search and depot, whichever tab is open. */
  counts: Record<DriverDuty | 'all' | 'licenseExpiring', number>;
};

/** GET /api/v1/drivers/:id/vehicles has a Page of these. Times are ISO strings in UTC. */
export type DriverVehicle = {
  vehicle: Vehicle;
  shift: Shift;
  from: string;
  /** Null while the driver has the vehicle. */
  until: string | null;
};
