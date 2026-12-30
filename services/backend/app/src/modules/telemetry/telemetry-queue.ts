import type { JobsOptions } from 'bullmq';
import type { TrackerTelemetry } from '../sources/dto/tracker-telemetry.dto.js';

export const TELEMETRY_QUEUE = 'telemetry';

/** Tracker telemetry as JSON, which has no dates. */
export type TelemetryJob = Omit<TrackerTelemetry, 'recordedAt'> & { recordedAt: string };

export const toTelemetryJob = (telemetry: TrackerTelemetry): TelemetryJob => ({
  ...telemetry,
  recordedAt: telemetry.recordedAt.toISOString(),
});

export const fromTelemetryJob = (job: TelemetryJob): TrackerTelemetry => ({
  ...job,
  recordedAt: new Date(job.recordedAt),
});

export const telemetryJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
} satisfies JobsOptions;
