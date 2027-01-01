import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Me } from '@tracker/types/company';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { DB, type Database } from '@/db/database';
import { withCompany } from '@/db/with-company';
import { SESSION_SCHEME } from '@/openapi';
import { depotSchema } from '../depots/depot.schema';
import { requireDepot } from '../depots/depots.service';
import { CompanyGuard, CurrentCompany } from './company.guard';
import type { ActiveCompany } from './memberships';
import { COMPANY_ROLES } from './roles';

const meSchema = z
  .object({
    user: z.object({ id: z.string(), name: z.string(), email: z.string() }),
    company: z.object({ id: z.string(), name: z.string() }),
    role: z.enum(COMPANY_ROLES),
    depot: depotSchema
      .nullable()
      .describe('The only depot the person may change, or null for every depot.'),
  })
  .meta({ id: 'Me' }) satisfies z.ZodType<Me>;

@ApiTags('Session')
@Controller('me')
@UseGuards(CompanyGuard)
export class MeController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Get()
  @ApiSecurity(SESSION_SCHEME)
  @ApiOperation({ operationId: 'getMe', summary: 'The signed-in person, their company and role' })
  @ApiResponse({ status: 200, description: 'Signed in.', standardSchema: meSchema })
  @ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
  @ApiErrorResponse(403, 'The person is in no company. The code is NO_ACTIVE_COMPANY.')
  async me(
    @Session() { user }: UserSession,
    @CurrentCompany() company: ActiveCompany,
  ): Promise<Me> {
    return {
      user: { id: user.id, name: user.name, email: user.email },
      company: { id: company.id, name: company.name },
      role: company.role,
      depot: await this.depotOf(company),
    };
  }

  private async depotOf({ id: companyId, depotId }: ActiveCompany): Promise<Me['depot']> {
    if (depotId === null) return null;
    const { id, name } = await withCompany(this.db, companyId, (tx) =>
      requireDepot(tx, companyId, depotId),
    );
    return { id, name };
  }
}
