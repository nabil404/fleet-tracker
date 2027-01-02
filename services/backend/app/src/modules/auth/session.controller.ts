import { Controller, HttpCode, Inject, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { and, eq, sql } from 'drizzle-orm';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { DB, type Database } from '@/db/database';
import { member, session as sessions } from '@/db/schema';
import { SESSION_SCHEME } from '@/openapi';
import { IDLE_TIMEOUT_MS } from './auth.config';

@ApiTags('Session')
@Controller('session')
export class SessionController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Post('activity')
  @HttpCode(204)
  @ApiSecurity(SESSION_SCHEME)
  @ApiOperation({
    operationId: 'reportActivity',
    summary: 'Keep a session open while the person uses the app',
    description:
      'Without "Keep me signed in", a session ends 30 minutes after the last call. It also sets when the person was last active, which the Users page and the list of devices show.',
  })
  @ApiResponse({ status: 204, description: 'The session is open.' })
  @ApiErrorResponse(401, 'The session has ended. The code is AUTH_UNAUTHENTICATED.')
  async reportActivity(@Session() { session }: UserSession): Promise<void> {
    await this.db
      .update(sessions)
      // Also sets updatedAt, which Settings shows as when the device was last active.
      .set({
        expiresAt: sql`case when ${sessions.idleTimeout}
          then ${sql.param(new Date(Date.now() + IDLE_TIMEOUT_MS), sessions.expiresAt)}::timestamp
          else ${sessions.expiresAt} end`,
      })
      .where(eq(sessions.id, session.id));
    const { userId, activeOrganizationId: companyId } = session;
    if (!companyId) return;
    await this.db
      .update(member)
      .set({ lastActiveAt: new Date() })
      .where(and(eq(member.userId, userId), eq(member.organizationId, companyId)));
  }
}
