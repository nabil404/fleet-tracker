import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Me } from '@tracker/types/company';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { SESSION_SCHEME } from '@/openapi';
import { CompanyGuard, CurrentCompany } from './company.guard';
import type { ActiveCompany } from './memberships';
import { COMPANY_ROLES } from './roles';

const meSchema = z
  .object({
    user: z.object({ id: z.string(), name: z.string(), email: z.string() }),
    company: z.object({ id: z.string(), name: z.string() }),
    role: z.enum(COMPANY_ROLES),
  })
  .meta({ id: 'Me' }) satisfies z.ZodType<Me>;

@ApiTags('Session')
@Controller('me')
@UseGuards(CompanyGuard)
export class MeController {
  @Get()
  @ApiSecurity(SESSION_SCHEME)
  @ApiOperation({ operationId: 'getMe', summary: 'The signed-in person, their company and role' })
  @ApiResponse({ status: 200, description: 'Signed in.', standardSchema: meSchema })
  @ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
  @ApiErrorResponse(403, 'The person is in no company. The code is NO_ACTIVE_COMPANY.')
  me(@Session() { user }: UserSession, @CurrentCompany() company: ActiveCompany): Me {
    return {
      user: { id: user.id, name: user.name, email: user.email },
      company: { id: company.id, name: company.name },
      role: company.role,
    };
  }
}
