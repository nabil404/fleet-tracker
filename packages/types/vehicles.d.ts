import type { Depot } from './depots';
import type { ExpiryStatus } from './drivers';
import type { Page } from './pagination';
import type { Vehicle } from './trackers';
import type { DrivenTrip, ListedTrip, TripOfVehicle } from './trips';

export type VehicleType = 'truck' | 'coveredVan';
export type PaperKind = 'registration' | 'fitness' | 'insurance' | 'routePermit';

/**
 * `notConnected` has no tracker, or one that has not reported yet. `offline` has a tracker
 * that stopped reporting or is faulty. `active` moves. `idle` stands with the engine on, or
 * moved in the last 30 minutes when the tracker does not report the engine.
 */
export type VehicleStatus =
  | 'inMaintenance'
  | 'notConnected'
  | 'offline'
  | 'active'
  | 'idle'
  | 'parked';

export type Paper = {
  kind: PaperKind;
  /** A date, such as 2027-05-31. */
  expiresOn: string | null;
  /** `missing` has no date. */
  status: ExpiryStatus | 'missing';
  /** Whether there is a scan or photo, at /vehicles/:id/papers/:kind/file. */
  hasFile: boolean;
};

/** A driver, as a vehicle and its trips show them. */
export type VehicleDriver = {
  id: string;
  name: string;
  photoUrl: string | null;
  phoneNumber: string;
};

/** The details are null only on a vehicle from before they existed. Times are ISO, in UTC. */
export type FleetVehicle = Vehicle & {
  plate: string | null;
  type: VehicleType | null;
  model: string | null;
  capacityTonnes: number | null;
  depot: Depot | null;
  odometerKm: number | null;
  nextServiceKm: number | null;
  status: VehicleStatus;
  /** Null when it has had none yet. */
  lastPosition: { at: string; latitude: number; longitude: number; speedKmh: number } | null;
  tracker: {
    id: string;
    /** The newest report, with or without a position. */
    lastSignalAt: string | null;
    /** Left out for a dispatcher, because it works like a key. */
    number?: string;
    /** Its last 4 digits. */
    numberEnd: string;
  } | null;
  /** The current time in the workshop. Expected back on a date, such as 2027-05-31. */
  maintenance: { reason: string; expectedBackOn: string; since: string } | null;
  /** Who normally drives it. Filled in for a new trip. */
  usualDriver: VehicleDriver | null;
  /** The one on the road now, or else the next one. */
  trip: TripOfVehicle | null;
  /** How many trips have not ended. */
  openTrips: number;
  /** Always one of each kind, in the same order. */
  papers: Paper[];
};

/** GET /api/v1/vehicles */
export type VehicleList = Page<FleetVehicle> & {
  /** For the tabs: how many vehicles match the search and filters, whichever tab is open. */
  counts: Record<VehicleTab | 'all', number>;
};

/** `available` is idle or parked. `papersExpiring` includes papers that have expired. */
export type VehicleTab = 'available' | 'active' | 'inMaintenance' | 'offline' | 'papersExpiring';

/** GET /api/v1/vehicles/:id */
export type VehicleDetails = FleetVehicle & {
  lastMovedAt: string | null;
  distanceTodayKm: number;
};

/** GET /api/v1/vehicles/:id/trips has a Page of these. */
export type VehicleTrip = ListedTrip & { driver: VehicleDriver | null };

/** GET /api/v1/vehicles/:id/drivers has a Page of these. */
export type DriverOfVehicle = DrivenTrip & { driver: VehicleDriver };

/** GET /api/v1/vehicles/:id/maintenance has a Page of these. */
export type Maintenance = {
  id: string;
  reason: string;
  expectedBackOn: string;
  from: string;
  /** Null while the vehicle is in the workshop. */
  until: string | null;
};
