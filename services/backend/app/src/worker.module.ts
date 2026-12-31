import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CATCHUP_QUEUE, CatchupProcessor } from './modules/catchup/catchup.processor';
import { CatchupService } from './modules/catchup/catchup.service';
import { CONFIG, type AppConfig } from './config/config';
import { DatabaseModule } from './db/database.module';
import { FILE_CLEANUP_QUEUE, FileCleanupProcessor } from './modules/files/file-cleanup.processor';
import { FilesModule } from './modules/files/files.module';
import { RealtimeEvents } from './modules/realtime/realtime-events';
import { TelemetryStore } from './modules/telemetry/telemetry-store';
import { TelemetryProcessor } from './modules/telemetry/telemetry.processor';
import { SourcesModule } from './modules/sources/sources.module';

@Module({
  imports: [
    DatabaseModule,
    BullModule.forRootAsync({
      inject: [CONFIG],
      useFactory: (config: AppConfig) => ({
        connection: { url: config.redisUrl, maxRetriesPerRequest: null },
      }),
    }),
    BullModule.registerQueue({ name: CATCHUP_QUEUE }, { name: FILE_CLEANUP_QUEUE }),
    SourcesModule,
    FilesModule,
  ],
  providers: [
    RealtimeEvents,
    TelemetryStore,
    TelemetryProcessor,
    CatchupService,
    CatchupProcessor,
    FileCleanupProcessor,
  ],
})
export class WorkerModule {}
