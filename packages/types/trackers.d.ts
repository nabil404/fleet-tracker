import type { Page } from './pagination';

/** Works out as `offline` 15 minutes after the last report. `waiting` has had none yet. */
export type TrackerStatus = 'connected' | 'waiting' | 'offline' | 'faulty';

/** Times are ISO strings in UTC. */
export type Tracker = {
  id: string;
  /** Works like a key: whoever has it can send positions. Left out for a dispatcher. */
  number?: string;
  /** Its last 4 digits, to tell trackers apart. */
  numberEnd: string;
  /** Null for a tracker that was added without one. */
  phoneNumber: string | null;
  status: TrackerStatus;
  vehicle: Vehicle | null;
  /** The depot of its vehicle. Null without a vehicle, or when the vehicle has no depot. */
  depotId: string | null;
  /** The newest report under the current number. */
  lastSignal: {
    at: string;
    /** Null when the device had no GPS fix. */
    location: { latitude: number; longitude: number } | null;
    batteryPercent: number | null;
  } | null;
};

/** GET /api/v1/trackers */
export type TrackerList = Page<Tracker> & {
  /** For the tabs: how many trackers match the search, whichever tab is open. */
  counts: Record<TrackerStatus | 'all' | 'notLinked', number>;
};

/** GET /api/v1/trackers/:id/setup. What the Traccar Client app needs. */
export type TrackerSetup = {
  /** Shown as a QR code. The app reads every setting from it. */
  link: string;
  serverUrl: string;
  number: string;
  accuracy: 'highest';
  intervalSeconds: number;
  heartbeatSeconds: number;
};

/** GET /api/v1/trackers/:id/history has a Page of these. */
export type TrackerEvent =
  /** `until` is null while the tracker is on the vehicle. */
  | { type: 'vehicle'; vehicle: Vehicle; from: string; until: string | null }
  /** Only the latest renewal is kept. */
  | { type: 'numberRenewed'; at: string };

/** Names a vehicle. `name` is its ID on screen, such as TRK-1042. FleetVehicle has the rest. */
export type Vehicle = { id: string; name: string };
