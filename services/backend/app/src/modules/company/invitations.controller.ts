import { Body, Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AllowAnonymous,
  AuthService,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import type { InvitationPreview } from '@tracker/types/company';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { toFieldErrors } from '@/common/errors/field-errors';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception';
import type { Auth } from '../auth/auth.config';
import { brokenPasswordRules } from '../auth/password-policy';
import { InvitationsService, type NewPerson } from './invitations.service';
import { INVITED_ROLES } from './roles';

const previewSchema = z
  .object({
    companyName: z.string(),
    inviterName: z.string(),
    name: z.string().describe('What the inviter called the person, who can change it.'),
    email: z.string(),
    role: z.enum(INVITED_ROLES),
    hasAccount: z
      .boolean()
      .describe('The invited person must sign in to accept, instead of choosing a password.'),
  })
  .meta({ id: 'InvitationPreview' }) satisfies z.ZodType<InvitationPreview>;

const newPersonSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    password: z.string().max(128).describe('At least 12 characters, with a number and a symbol.'),
    acceptTerms: z.literal(true),
  })
  .meta({ id: 'NewPerson' });

const NOT_VALID =
  'The invitation is wrong, used, cancelled or out of date. The code is INVITATION_NOT_VALID.';

@ApiTags('Invitations')
@Controller('invitations/:token')
@AllowAnonymous()
export class InvitationsController {
  constructor(
    private readonly invitations: InvitationsService,
    private readonly auth: AuthService<Auth>,
  ) {}

  @Get()
  @ApiOperation({ operationId: 'getInvitation', summary: 'Who invited whom to which company' })
  @ApiResponse({ status: 200, description: 'It can be accepted.', standardSchema: previewSchema })
  @ApiErrorResponse(404, NOT_VALID)
  preview(@Param('token') token: string): Promise<InvitationPreview> {
    return this.invitations.preview(token);
  }

  @Post('accept')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'acceptInvitation',
    summary: 'Join the company',
    description:
      'Creates the account and signs in. If the invited email already has an account, its owner must be signed in, and the body is ignored.',
  })
  @ApiResponse({ status: 204, description: 'Joined. A new account also gets a session cookie.' })
  @ApiErrorResponse(400, 'The name, password or terms are invalid. The code is VALIDATION_FAILED.')
  @ApiErrorResponse(
    403,
    'The invited email has an account and its owner is not signed in. The code is INVITATION_SIGN_IN_REQUIRED.',
  )
  @ApiErrorResponse(404, NOT_VALID)
  // The schema only documents the body. It is validated below.
  async accept(
    @Param('token') token: string,
    @Body({ schema: newPersonSchema }) body: unknown,
    @Session() current: UserSession | null,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const { hasAccount } = await this.invitations.preview(token);
    if (hasAccount) {
      await this.invitations.join(token, current);
      return;
    }
    const person = parseNewPerson(body);
    const email = await this.invitations.register(token, person);
    const { headers } = await this.auth.api.signInEmail({
      body: { email, password: person.password },
      headers: fromNodeHeaders(request.headers),
      returnHeaders: true,
    });
    response.append('Set-Cookie', headers.getSetCookie());
  }
}

function parseNewPerson(body: unknown): NewPerson {
  const { data, error } = newPersonSchema.safeParse(body);
  if (error) throw new ValidationFailedException(toFieldErrors(error));
  const broken = brokenPasswordRules(data.password);
  if (broken.length > 0) throw new ValidationFailedException({ password: broken });
  return data;
}
