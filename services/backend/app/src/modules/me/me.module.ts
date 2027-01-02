import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { MeController } from './me.controller';
import { MeService } from './me.service';

@Module({ imports: [FilesModule], controllers: [MeController], providers: [MeService] })
export class MeModule {}
