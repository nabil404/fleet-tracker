import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { RealtimeEvents } from '../realtime/realtime-events';
import { fromTelemetryJob, TELEMETRY_QUEUE, type TelemetryJob } from './telemetry-queue';
import { TelemetryStore } from './telemetry-store';

@Processor(TELEMETRY_QUEUE, { concurrency: 5 })
export class TelemetryProcessor extends WorkerHost {
  private readonly logger = new Logger(TelemetryProcessor.name);

  constructor(
    private readonly store: TelemetryStore,
    private readonly realtime: RealtimeEvents,
  ) {
    super();
  }

  async process(job: Job<TelemetryJob>): Promise<void> {
    const saved = await this.store.save(fromTelemetryJob(job.data));
    if (saved.outcome === 'unregistered') {
      const tracker = job.data.trackerUniqueId.slice(-4);
      this.logger.warn(`Skipped a report from tracker …${tracker}: not registered`);
      return;
    }

    // Includes duplicates: an earlier attempt may have saved without publishing.
    if (saved.outcome !== 'unassigned' && saved.latest) await this.realtime.publish(saved.latest);
  }
}
