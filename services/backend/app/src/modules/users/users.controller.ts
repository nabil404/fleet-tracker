import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ACCESS } from '@tracker/types/access';
import type { User, UserList } from '@tracker/types/users';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { SESSION_SCHEME } from '@/openapi';
import { AllowRoles, CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import {
  newOwnerSchema,
  newUserSchema,
  userChangesSchema,
  userListSchema,
  userQuerySchema,
  userSchema,
} from './user.schema';
import { UsersService } from './users.service';

const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';
const NOT_FOUND = 'The company has no such user.';
const NO_SUCH = 'The company has no such user or depot.';
const Id = () => Param('id', ParseUUIDPipe);

@ApiTags('Users')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(
  403,
  'The code is ROLE_NOT_ALLOWED for anyone but an admin, OWNER_ONLY for a change to an admin by anyone but the owner, OWN_ACCESS_LOCKED for a change to the own access, or NO_ACTIVE_COMPANY for a person in no company.',
)
@Controller('users')
@UseGuards(CompanyGuard)
@AllowRoles(ACCESS.users.edit)
// The schemas in @Body and @Query only document the input. parseInput() validates it.
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({
    operationId: 'listUsers',
    summary: 'The people in the company and those invited to it, by name',
  })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: userListSchema })
  @ApiErrorResponse(400, 'A query parameter is invalid. The code is VALIDATION_FAILED.')
  list(
    @CurrentCompany() company: ActiveCompany,
    @Query({ schema: userQuerySchema }) query: unknown,
  ): Promise<UserList> {
    return this.users.list(company.id, parseInput(userQuerySchema, query));
  }

  @Post()
  @ApiOperation({
    operationId: 'inviteUser',
    summary: 'Invite someone by email',
    description: 'The link works once, for 7 days.',
  })
  @ApiResponse({ status: 201, description: 'Invited.', standardSchema: userSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, 'The company has no such depot.')
  @ApiErrorResponse(
    409,
    'Someone in the company, or with an invitation, has this email. The code is USER_EMAIL_TAKEN, with userName in params.',
  )
  invite(
    @CurrentCompany() company: ActiveCompany,
    @Body({ schema: newUserSchema }) body: unknown,
  ): Promise<User> {
    return this.users.invite(company, parseInput(newUserSchema, body));
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getUser', summary: 'One user' })
  @ApiResponse({ status: 200, description: 'The user.', standardSchema: userSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  get(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<User> {
    return this.users.get(company.id, id);
  }

  @Patch(':id')
  @ApiOperation({
    operationId: 'updateUser',
    summary: 'Change the name, phone number, role or depots',
    description: 'A new role or depot applies from the next request of the person.',
  })
  @ApiResponse({ status: 200, description: 'Changed.', standardSchema: userSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NO_SUCH)
  update(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: userChangesSchema }) body: unknown,
  ): Promise<User> {
    return this.users.update(company, id, parseInput(userChangesSchema, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'removeUser',
    summary: 'Remove someone, or cancel their invitation',
    description: 'Signs the person out. The link of an invitation stops working.',
  })
  @ApiResponse({ status: 204, description: 'Removed. It can be restored.' })
  @ApiErrorResponse(404, NOT_FOUND)
  remove(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.users.remove(company, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({ operationId: 'restoreUser', summary: 'Undo removing a user or an invitation' })
  @ApiResponse({ status: 200, description: 'In the list again.', standardSchema: userSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(
    409,
    'The code is USER_EMAIL_TAKEN when they were invited again since, or DEPOT_REMOVED.',
  )
  restore(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<User> {
    return this.users.restore(company, id);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'suspendUser',
    summary: 'Sign someone out and keep them out',
    description: 'Lasts until the access is restored.',
  })
  @ApiResponse({ status: 200, description: 'Suspended.', standardSchema: userSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'The person has not joined yet.')
  suspend(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<User> {
    return this.users.suspend(company, id);
  }

  @Post(':id/restore-access')
  @HttpCode(200)
  @ApiOperation({ operationId: 'restoreUserAccess', summary: 'End a suspension' })
  @ApiResponse({ status: 200, description: 'They can sign in.', standardSchema: userSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'The person has not joined yet.')
  restoreAccess(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<User> {
    return this.users.restoreAccess(company, id);
  }

  @Post(':id/resend-invitation')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'resendInvitation',
    summary: 'Send the invitation again',
    description: 'The same link then works for another 7 days.',
  })
  @ApiResponse({ status: 200, description: 'Sent.', standardSchema: userSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'The person has joined, or a depot was removed. Then it is DEPOT_REMOVED.')
  resendInvitation(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<User> {
    return this.users.resendInvitation(company, id);
  }

  @Post(':id/send-password-reset')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'sendPasswordReset',
    summary: 'Email someone a link to choose a new password',
  })
  @ApiResponse({ status: 204, description: 'The link works once, for 30 minutes.' })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'The person has not joined yet.')
  sendPasswordReset(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.users.sendPasswordReset(company, id);
  }

  @Post(':id/make-owner')
  @AllowRoles(ACCESS.admins.edit)
  @HttpCode(200)
  @ApiOperation({
    operationId: 'makeOwner',
    summary: 'Give the company to another admin',
    description:
      'Only the owner can, with their password. They stay an admin. The code for a wrong password is AUTH_WRONG_PASSWORD, with the status 403.',
  })
  @ApiResponse({ status: 200, description: 'The new owner.', standardSchema: userSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'The person is not an active admin.')
  @ApiErrorResponse(
    429,
    'Too many wrong passwords. The code is AUTH_ACCOUNT_LOCKED, with retryAfterSeconds in params.',
  )
  makeOwner(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: newOwnerSchema }) body: unknown,
  ): Promise<User> {
    return this.users.makeOwner(company, id, parseInput(newOwnerSchema, body).password);
  }
}
