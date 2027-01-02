import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ErrorEnvelopeFilter } from './common/errors/error-envelope.filter';
import { CONFIG, type AppConfig } from './config/config';
import { AuthModule } from './modules/auth/auth.module';
import { SessionController } from './modules/auth/session.controller';
import { SessionGuard } from './modules/auth/session.guard';
import { CATCHUP_QUEUE } from './modules/catchup/catchup.processor';
import { CompanyModule } from './modules/company/company.module';
import { DatabaseModule } from './db/database.module';
import { DepotsModule } from './modules/depots/depots.module';
import { DriversModule } from './modules/drivers/drivers.module';
import { FILE_CLEANUP_QUEUE } from './modules/files/file-cleanup.processor';
import { MeModule } from './modules/me/me.module';
import { RealtimeEvents } from './modules/realtime/realtime-events';
import { RealtimeGateway } from './modules/realtime/realtime.gateway';
import { TelemetryStore } from './modules/telemetry/telemetry-store';
import { TelemetryController } from './modules/sources/telemetry.controller';
import { TrackersModule } from './modules/trackers/trackers.module';
import { UsersModule } from './modules/users/users.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';
import { SourcesModule } from './modules/sources/sources.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    CompanyModule,
    BullModule.forRootAsync({
      inject: [CONFIG],
      useFactory: (config: AppConfig) => ({
        // Fail at once instead of holding requests while Redis is away.
        connection: { url: config.redisUrl, enableOfflineQueue: false, maxRetriesPerRequest: 1 },
      }),
    }),
    // Only for Bull Board. The worker fills and runs these queues.
    BullModule.registerQueue({ name: CATCHUP_QUEUE }, { name: FILE_CLEANUP_QUEUE }),
    SourcesModule,
    DepotsModule,
    DriversModule,
    MeModule,
    TrackersModule,
    UsersModule,
    VehiclesModule,
  ],
  controllers: [TelemetryController, SessionController],
  providers: [
    { provide: APP_FILTER, useClass: ErrorEnvelopeFilter },
    { provide: APP_GUARD, useClass: SessionGuard },
    RealtimeEvents,
    RealtimeGateway,
    TelemetryStore,
  ],
})
export class ApiModule {}
