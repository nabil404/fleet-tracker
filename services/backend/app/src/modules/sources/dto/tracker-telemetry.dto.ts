/** The system a report came through. A label only: nothing after the queue may depend on it. */
export type SourceName = 'traccar';

export type TrackerLocation = {
  latitude: number;
  longitude: number;
  speedKmh: number;
  course: number | null;
  altitudeM: number | null;
  accuracyM: number | null;
};

/** One report from a tracker, in the format every source converts to. */
export type TrackerTelemetry = {
  source: SourceName;
  trackerUniqueId: string;
  /** GPS time, or the device's own time when there is no location. */
  recordedAt: Date;
  /** Null when the device had no new GPS fix. */
  location: TrackerLocation | null;
  ignition: boolean | null;
  batteryPercent: number | null;
};
