import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  TELEMETRY_QUEUE,
  telemetryJobOptions,
  toTelemetryJob,
  type TelemetryJob,
} from '../telemetry/telemetry-queue.js';
import { reportKey, TelemetryStore } from '../telemetry/telemetry-store.js';
import { TELEMETRY_SOURCE } from '../sources/constants/sources.tokens.js';
import type { TrackerTelemetry } from '../sources/dto/tracker-telemetry.dto.js';
import type { TelemetrySource } from '../sources/interfaces/telemetry-source.interface.js';

/** Finds reports that the source has and we missed, and queues them like new ones. */
@Injectable()
export class CatchupService {
  private readonly logger = new Logger(CatchupService.name);

  constructor(
    @Inject(TELEMETRY_SOURCE) private readonly source: TelemetrySource,
    private readonly store: TelemetryStore,
    @InjectQueue(TELEMETRY_QUEUE) private readonly queue: Queue<TelemetryJob>,
  ) {}

  async run(
    lookbackMs: number,
    now = new Date(),
  ): Promise<{ queued: number; failedTrackers: number }> {
    const from = new Date(now.getTime() - lookbackMs);
    let queued = 0;
    let failedTrackers = 0;

    for (const uniqueId of await this.store.activeTrackerIds(now)) {
      try {
        queued += await this.recover(uniqueId, from, now);
      } catch (error) {
        failedTrackers++;
        this.logger.error(
          `Catch-up failed for tracker …${uniqueId.slice(-4)}: ${(error as Error).message}`,
        );
      }
    }
    if (queued > 0) this.logger.log(`Recovered ${queued} missed reports`);
    return { queued, failedTrackers };
  }

  private async recover(uniqueId: string, from: Date, now: Date): Promise<number> {
    const missing = new Map<string, TrackerTelemetry>();
    for (const telemetry of await this.source.history(uniqueId, from, now)) {
      missing.set(reportKey(telemetry), telemetry);
    }
    if (missing.size === 0) return 0;

    for (const key of await this.store.savedReports(uniqueId, from)) missing.delete(key);
    await this.queue.addBulk(
      [...missing.values()].map((telemetry) => ({
        name: 'telemetry',
        data: toTelemetryJob(telemetry),
        opts: telemetryJobOptions,
      })),
    );
    return missing.size;
  }
}
