import { z } from 'zod';
import type { TrackerTelemetry } from '../dto/tracker-telemetry.dto.js';

const KMH_PER_KNOT = 1.852;
const MAX_AHEAD_MS = 5 * 60 * 1000;

const traccarPositionSchema = z.object({
  serverTime: z.iso.datetime({ offset: true }).nullish(),
  deviceTime: z.iso.datetime({ offset: true }),
  fixTime: z.iso.datetime({ offset: true }),
  outdated: z.boolean().default(false),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speed: z.number().min(0).default(0),
  course: z.number().nullish(),
  altitude: z.number().nullish(),
  accuracy: z.number().nullish(),
  attributes: z
    .object({ ignition: z.boolean().optional(), batteryLevel: z.number().optional() })
    .default({}),
});

/** What Traccar sends when it forwards a position. Other fields are dropped. */
export const traccarPayloadSchema = z.object({
  position: traccarPositionSchema,
  device: z.object({ uniqueId: z.string().min(1) }),
});

export type TraccarPayload = z.infer<typeof traccarPayloadSchema>;

export type ConversionResult =
  { ok: true; telemetry: TrackerTelemetry } | { ok: false; reason: 'future' };

export function toTrackerTelemetry(payload: TraccarPayload, now: Date): ConversionResult {
  const { position, device } = payload;
  // Without a GPS fix, Traccar repeats the last known place, speed and GPS time.
  const hasFix = !position.outdated;
  const recordedAt = new Date(hasFix ? position.fixTime : position.deviceTime);
  // Compare with when Traccar received it. Catch-up and retries run later, when a
  // wrong future time may already have passed.
  const receivedAt = position.serverTime ? Date.parse(position.serverTime) : Infinity;
  const latestAllowed = Math.min(receivedAt, now.getTime()) + MAX_AHEAD_MS;
  // A wrong device clock would otherwise freeze the vehicle until that date.
  if (recordedAt.getTime() > latestAllowed) return { ok: false, reason: 'future' };

  return {
    ok: true,
    telemetry: {
      source: 'traccar',
      trackerUniqueId: device.uniqueId,
      recordedAt,
      location: hasFix
        ? {
            latitude: position.latitude,
            longitude: position.longitude,
            speedKmh: position.speed * KMH_PER_KNOT,
            course: position.course ?? null,
            altitudeM: position.altitude ?? null,
            // Traccar fills in 0 when the device sent no accuracy.
            accuracyM: position.accuracy || null,
          }
        : null,
      ignition: position.attributes.ignition ?? null,
      batteryPercent: toPercent(position.attributes.batteryLevel),
    },
  };
}

/** A wrong battery level must not cost us the rest of the report. */
function toPercent(level: number | undefined): number | null {
  return level !== undefined && level >= 0 && level <= 100 ? level : null;
}
