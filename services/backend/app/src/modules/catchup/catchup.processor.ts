import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import type { OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { CatchupService } from './catchup.service.js';

export const CATCHUP_QUEUE = 'catchup';

type CatchupJob = { lookbackMs: number };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const recent: CatchupJob = { lookbackMs: 15 * MINUTE_MS };
const lastDay: CatchupJob = { lookbackMs: 24 * HOUR_MS };
const opts = { removeOnComplete: 100, removeOnFail: 100 };

/** Runs catch-up on a timer. One at a time, so runs never overlap. */
@Processor(CATCHUP_QUEUE, { concurrency: 1 })
export class CatchupProcessor extends WorkerHost implements OnApplicationBootstrap {
  constructor(
    private readonly catchup: CatchupService,
    @InjectQueue(CATCHUP_QUEUE) private readonly queue: Queue<CatchupJob>,
  ) {
    super();
  }

  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'recent',
      { every: MINUTE_MS },
      { name: 'recent', data: recent, opts },
    );
    await this.queue.upsertJobScheduler(
      'last-day',
      { every: HOUR_MS },
      { name: 'last-day', data: lastDay, opts },
    );
    // The worker may have been down, so do not wait for the timer.
    await this.queue.add('startup', lastDay, opts);
  }

  async process(job: Job<CatchupJob>) {
    return this.catchup.run(job.data.lookbackMs);
  }
}
