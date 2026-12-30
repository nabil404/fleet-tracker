import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ErrorEnvelopeFilter } from './common/errors/error-envelope.filter.js';
import { CONFIG, type AppConfig } from './config/config.js';
import { CATCHUP_QUEUE } from './modules/catchup/catchup.processor.js';
import { DatabaseModule } from './db/database.module.js';
import { RealtimeEvents } from './modules/realtime/realtime-events.js';
import { RealtimeGateway } from './modules/realtime/realtime.gateway.js';
import { TelemetryStore } from './modules/telemetry/telemetry-store.js';
import { TelemetryController } from './modules/sources/telemetry.controller.js';
import { SourcesModule } from './modules/sources/sources.module.js';

@Module({
  imports: [
    DatabaseModule,
    BullModule.forRootAsync({
      inject: [CONFIG],
      useFactory: (config: AppConfig) => ({
        // Fail at once instead of holding requests while Redis is away.
        connection: { url: config.redisUrl, enableOfflineQueue: false, maxRetriesPerRequest: 1 },
      }),
    }),
    // Only for Bull Board. The worker fills and runs this queue.
    BullModule.registerQueue({ name: CATCHUP_QUEUE }),
    SourcesModule,
  ],
  controllers: [TelemetryController],
  providers: [
    { provide: APP_FILTER, useClass: ErrorEnvelopeFilter },
    RealtimeEvents,
    RealtimeGateway,
    TelemetryStore,
  ],
})
export class ApiModule {}
