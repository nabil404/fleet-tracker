import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CATCHUP_QUEUE, CatchupProcessor } from './modules/catchup/catchup.processor.js';
import { CatchupService } from './modules/catchup/catchup.service.js';
import { CONFIG, type AppConfig } from './config/config.js';
import { DatabaseModule } from './db/database.module.js';
import { RealtimeEvents } from './modules/realtime/realtime-events.js';
import { TelemetryStore } from './modules/telemetry/telemetry-store.js';
import { TelemetryProcessor } from './modules/telemetry/telemetry.processor.js';
import { SourcesModule } from './modules/sources/sources.module.js';

@Module({
  imports: [
    DatabaseModule,
    BullModule.forRootAsync({
      inject: [CONFIG],
      useFactory: (config: AppConfig) => ({
        connection: { url: config.redisUrl, maxRetriesPerRequest: null },
      }),
    }),
    BullModule.registerQueue({ name: CATCHUP_QUEUE }),
    SourcesModule,
  ],
  providers: [RealtimeEvents, TelemetryStore, TelemetryProcessor, CatchupService, CatchupProcessor],
})
export class WorkerModule {}
