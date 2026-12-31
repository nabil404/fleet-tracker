import { Module } from '@nestjs/common';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';
import { MeController } from './me.controller';

@Module({
  controllers: [MeController, InvitationsController],
  providers: [InvitationsService],
})
export class CompanyModule {}
