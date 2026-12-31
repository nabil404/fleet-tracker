import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { FilesService } from './files.service';

export const FILE_CLEANUP_QUEUE = 'file-cleanup';

const HOUR_MS = 60 * 60_000;

/** Deletes files that nothing refers to: replaced ones, and uploads that were cut off. */
@Processor(FILE_CLEANUP_QUEUE, { concurrency: 1 })
export class FileCleanupProcessor extends WorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger(FileCleanupProcessor.name);

  constructor(
    private readonly files: FilesService,
    @InjectQueue(FILE_CLEANUP_QUEUE) private readonly queue: Queue,
  ) {
    super();
  }

  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      'hourly',
      { every: HOUR_MS },
      { name: 'hourly', opts: { removeOnComplete: 100, removeOnFail: 100 } },
    );
  }

  async process() {
    const removed = await this.files.removeUnused();
    if (removed > 0) this.logger.log(`Deleted ${removed} unused files`);
    return { removed };
  }
}
