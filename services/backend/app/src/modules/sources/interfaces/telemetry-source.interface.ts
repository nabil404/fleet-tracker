import type { FieldErrors } from '@tracker/types/errors';
import type { TrackerTelemetry } from '../dto/tracker-telemetry.dto';

export type ParseResult =
  | { outcome: 'accepted'; telemetry: TrackerTelemetry }
  /** Well formed, but not usable. Sending it again would not help. */
  | { outcome: 'refused'; reason: 'future'; trackerUniqueId: string }
  | { outcome: 'invalid'; fields: FieldErrors };

/** What every adapter provides. Nothing outside the adapters knows a source's own format. */
export interface TelemetrySource {
  /** Reads one report that the source pushed to us. */
  parse(body: unknown, now: Date): ParseResult;

  /** Reads stored reports, for catch-up. Leaves out malformed and refused ones. */
  history(trackerUniqueId: string, from: Date, to: Date): Promise<TrackerTelemetry[]>;

  /** Makes the source accept reports from a new tracker. Fails when it does not. */
  register(trackerUniqueId: string): Promise<void>;
}
