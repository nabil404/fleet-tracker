import { setTimeout as delay } from 'node:timers/promises';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  TELEMETRY_QUEUE,
  telemetryJobOptions,
  toTelemetryJob,
  type TelemetryJob,
} from '../telemetry/telemetry-queue.js';
import { TELEMETRY_SOURCE } from './constants/sources.tokens.js';
import type { ParseResult, TelemetrySource } from './interfaces/telemetry-source.interface.js';

const QUEUE_TIMEOUT_MS = 1500;

/** Takes in reports that a source pushes, and queues the usable ones. */
@Injectable()
export class SourcesService {
  private readonly logger = new Logger(SourcesService.name);

  constructor(
    @Inject(TELEMETRY_SOURCE) private readonly source: TelemetrySource,
    @InjectQueue(TELEMETRY_QUEUE) private readonly queue: Queue<TelemetryJob>,
  ) {}

  /** Fails when the report cannot be queued. */
  async receive(body: unknown): Promise<ParseResult> {
    const result = this.source.parse(body, new Date());
    if (result.outcome === 'accepted') {
      await this.enqueue(toTelemetryJob(result.telemetry));
    } else if (result.outcome === 'refused') {
      const tracker = result.trackerUniqueId.slice(-4);
      this.logger.warn(`Skipped a report from tracker …${tracker}: ${result.reason}`);
    } else {
      this.logger.warn(
        `Refused a report with invalid fields: ${Object.keys(result.fields).join(', ')}`,
      );
    }
    return result;
  }

  /** BullMQ waits for Redis to come back, so give up in time for the source to retry. */
  private async enqueue(job: TelemetryJob): Promise<void> {
    const cancel = new AbortController();
    const timeout = delay(QUEUE_TIMEOUT_MS, undefined, { signal: cancel.signal }).then(() => {
      throw new Error('Redis did not answer in time');
    });
    try {
      await Promise.race([this.queue.add('telemetry', job, telemetryJobOptions), timeout]);
    } finally {
      timeout.catch(() => {});
      cancel.abort();
    }
  }
}
