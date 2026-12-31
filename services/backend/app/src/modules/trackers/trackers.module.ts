import { Module } from '@nestjs/common';
import { SourcesModule } from '../sources/sources.module';
import { TrackersController } from './trackers.controller';
import { TrackersService } from './trackers.service';

@Module({
  imports: [SourcesModule],
  controllers: [TrackersController],
  providers: [TrackersService],
})
export class TrackersModule {}
