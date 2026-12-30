import type { TrackerTelemetry } from '@/modules/sources/dto/tracker-telemetry.dto.js';
import {
  toTrackerTelemetry,
  type TraccarPayload,
} from '@/modules/sources/adapters/traccar-payload.js';

const base = {
  id: 0,
  protocol: 'osmand',
  deviceTime: '2026-12-28T10:00:00.000+00:00',
  fixTime: '2026-12-28T10:00:00.000+00:00',
  outdated: false,
  valid: true,
  latitude: 23.8103,
  longitude: 90.4125,
  altitude: 8,
  speed: 10,
  course: 90,
  accuracy: 5,
  attributes: {},
};

/** A position as Traccar forwards it, with any field replaced. */
export function payload(
  overrides: Record<string, unknown> = {},
  uniqueId = 'phone-1',
): TraccarPayload {
  return {
    position: { ...base, ...overrides },
    device: { id: 1, uniqueId, name: 'My phone' },
  } as TraccarPayload;
}

/** What Traccar sends without a GPS fix: a new device time, with the last known place repeated. */
export const noFix = (deviceTime: string, attributes: Record<string, unknown> = {}) => ({
  outdated: true,
  deviceTime,
  attributes,
});

/** The same report after conversion. */
export function trackerTelemetry(
  overrides: Record<string, unknown> = {},
  uniqueId = 'phone-1',
): TrackerTelemetry {
  const converted = toTrackerTelemetry(payload(overrides, uniqueId), new Date());
  if (!converted.ok) throw new Error(converted.reason);
  return converted.telemetry;
}
