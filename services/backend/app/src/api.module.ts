import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ErrorEnvelopeFilter } from './common/errors/error-envelope.filter';
import { CONFIG, type AppConfig } from './config/config';
import { CATCHUP_QUEUE } from './modules/catchup/catchup.processor';
import { DatabaseModule } from './db/database.module';
import { RealtimeEvents } from './modules/realtime/realtime-events';
import { RealtimeGateway } from './modules/realtime/realtime.gateway';
import { TelemetryStore } from './modules/telemetry/telemetry-store';
import { TelemetryController } from './modules/sources/telemetry.controller';
import { SourcesModule } from './modules/sources/sources.module';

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
