import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TELEMETRY_QUEUE } from '../telemetry/telemetry-queue';
import { TraccarAdapter } from './adapters/traccar.adapter';
import { TELEMETRY_SOURCE } from './constants/sources.tokens';
import { SourcesService } from './sources.service';

@Module({
  imports: [BullModule.registerQueue({ name: TELEMETRY_QUEUE })],
  providers: [{ provide: TELEMETRY_SOURCE, useClass: TraccarAdapter }, SourcesService],
  exports: [BullModule, TELEMETRY_SOURCE, SourcesService],
})
export class SourcesModule {}
