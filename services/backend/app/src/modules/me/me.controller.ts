import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  UseGuards,
  type StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { Me } from '@tracker/types/company';
import type { DeviceList, Security } from '@tracker/types/me';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { SESSION_SCHEME } from '@/openapi';
import { CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import { FileBytes, TakesOneFile } from '../files/one-file.interceptor';
import {
  deviceListSchema,
  deviceQuerySchema,
  meSchema,
  newPasswordSchema,
  profileChangesSchema,
  securitySchema,
} from './me.schema';
import { MeService } from './me.service';

const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';

// Open to every role: each route reads and changes only the person who asks.
@ApiTags('Me')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(403, 'The person is in no company. The code is NO_ACTIVE_COMPANY.')
@Controller('me')
@UseGuards(CompanyGuard)
// The schemas in @Body and @Query only document the input. parseInput() validates it.
export class MeController {
  constructor(private readonly people: MeService) {}

  @Get()
  @ApiOperation({ operationId: 'getMe', summary: 'The signed-in person, their company and role' })
  @ApiResponse({ status: 200, description: 'Signed in.', standardSchema: meSchema })
  get(@CurrentCompany() company: ActiveCompany): Promise<Me> {
    return this.people.get(company);
  }

  @Patch()
  @ApiOperation({
    operationId: 'updateMe',
    summary: 'Change your own name or phone number',
    description: 'Nobody can change their own role or depots, and an email never changes.',
  })
  @ApiResponse({ status: 200, description: 'Changed.', standardSchema: meSchema })
  @ApiErrorResponse(400, INVALID)
  update(
    @CurrentCompany() company: ActiveCompany,
    @Session() { user }: UserSession,
    @Body({ schema: profileChangesSchema }) body: unknown,
  ): Promise<Me> {
    return this.people.update(company, user.id, parseInput(profileChangesSchema, body));
  }

  @Put('photo')
  @ApiOperation({
    operationId: 'setMyPhoto',
    summary: 'Add or replace your photo',
    description: 'It is stored as a square of 512 pixels, without the place it was taken.',
  })
  @TakesOneFile('JPEG, PNG or WebP, up to 10 MB.')
  @ApiResponse({ status: 200, description: 'Stored.', standardSchema: meSchema })
  setPhoto(@CurrentCompany() company: ActiveCompany, @FileBytes() bytes: Buffer): Promise<Me> {
    return this.people.setPhoto(company, bytes);
  }

  @Get('photo')
  // For this browser only. A new photo has a new address.
  @Header('Cache-Control', 'private, max-age=86400')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ operationId: 'getMyPhoto', summary: 'Your photo' })
  @ApiProduces('image/webp')
  @ApiResponse({
    status: 200,
    description: 'The picture.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiErrorResponse(404, 'There is no photo.')
  @ApiErrorResponse(503, 'The storage did not answer. The code is STORAGE_UNAVAILABLE.')
  photo(@CurrentCompany() company: ActiveCompany): Promise<StreamableFile> {
    return this.people.openPhoto(company);
  }

  @Delete('photo')
  @HttpCode(204)
  @ApiOperation({ operationId: 'removeMyPhoto', summary: 'Remove your photo' })
  @ApiResponse({ status: 204, description: 'There is no photo.' })
  removePhoto(@CurrentCompany() company: ActiveCompany): Promise<void> {
    return this.people.removePhoto(company);
  }

  @Get('security')
  @ApiOperation({
    operationId: 'getMySecurity',
    summary: 'When the password changed, and whether two-step sign-in is on',
    description: 'Better Auth turns two-step sign-in on and off, under /api/v1/auth/two-factor.',
  })
  @ApiResponse({ status: 200, description: 'The settings.', standardSchema: securitySchema })
  security(@Session() { user }: UserSession): Promise<Security> {
    return this.people.security(user.id);
  }

  @Put('password')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'changeMyPassword',
    summary: 'Change your password',
    description: 'Signs out every other device, and no device skips the two-step code any more.',
  })
  @ApiResponse({ status: 204, description: 'Changed. This device stays signed in.' })
  @ApiErrorResponse(
    400,
    'The code is VALIDATION_FAILED. The fields name each rule that the new password breaks, or PASSWORD_REUSED.',
  )
  @ApiErrorResponse(
    403,
    'The code is AUTH_WRONG_PASSWORD for the current password, or NO_ACTIVE_COMPANY.',
  )
  @ApiErrorResponse(
    429,
    'Too many wrong passwords, also at sign-in. The code is AUTH_ACCOUNT_LOCKED, with retryAfterSeconds in params.',
  )
  changePassword(
    @Session() session: UserSession,
    @Body({ schema: newPasswordSchema }) body: unknown,
  ): Promise<void> {
    return this.people.changePassword(session, parseInput(newPasswordSchema, body));
  }

  @Get('devices')
  @ApiOperation({
    operationId: 'listMyDevices',
    summary: 'Where you are signed in',
    description: 'This device first, then the last used.',
  })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: deviceListSchema })
  @ApiErrorResponse(400, 'A query parameter is invalid. The code is VALIDATION_FAILED.')
  devices(
    @Session() session: UserSession,
    @Query({ schema: deviceQuerySchema }) query: unknown,
  ): Promise<DeviceList> {
    return this.people.devices(session, parseInput(deviceQuerySchema, query));
  }

  @Delete('devices')
  @HttpCode(204)
  @ApiOperation({ operationId: 'signOutMyOtherDevices', summary: 'Sign out every other device' })
  @ApiResponse({ status: 204, description: 'Only this device is signed in.' })
  signOutOtherDevices(@Session() session: UserSession): Promise<void> {
    return this.people.signOutOtherDevices(session);
  }

  @Delete('devices/:id')
  @HttpCode(204)
  @ApiOperation({ operationId: 'signOutMyDevice', summary: 'Sign out one other device' })
  @ApiResponse({ status: 204, description: 'Signed out.' })
  @ApiErrorResponse(404, 'You are not signed in on such a device.')
  @ApiErrorResponse(409, 'It is this device. Use POST /api/v1/auth/sign-out.')
  signOutDevice(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.people.signOutDevice(session, id);
  }
}
