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
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ACCESS } from '@tracker/types/access';
import type { Page } from '@tracker/types/pagination';
import type { Tracker, TrackerEvent, TrackerList, TrackerSetup } from '@tracker/types/trackers';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { phoneNumberSchema } from '@/common/phone-number';
import { flag, pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';
import { SESSION_SCHEME } from '@/openapi';
import { AllowRoles, CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import { vehicleSchema } from '../vehicles/vehicle.schema';
import { TRACKER_STATUSES } from './tracker-status';
import { TrackersService } from './trackers.service';

const time = z.iso.datetime();

const trackerSchema = z
  .object({
    id: z.uuid(),
    number: z
      .string()
      .optional()
      .describe('Works like a key: whoever has it can send positions. Left out for a dispatcher.'),
    numberEnd: z.string().describe('The last 4 digits.'),
    phoneNumber: z.string().nullable(),
    status: z
      .enum(TRACKER_STATUSES)
      .describe('waiting: no report yet. offline: no report for 15 minutes.'),
    vehicle: vehicleSchema.nullable(),
    depotId: z.uuid().nullable().describe('The depot of its vehicle.'),
    lastSignal: z
      .object({
        at: time,
        location: z
          .object({ latitude: z.number(), longitude: z.number() })
          .nullable()
          .describe('Null when the device had no GPS fix.'),
        batteryPercent: z.number().nullable(),
      })
      .nullable()
      .describe('The newest report under the current number.'),
  })
  .meta({ id: 'Tracker' }) satisfies z.ZodType<Tracker>;

const trackerListSchema = pageSchema(trackerSchema)
  .extend({
    counts: z
      .object({
        all: z.int(),
        connected: z.int(),
        waiting: z.int(),
        offline: z.int(),
        faulty: z.int(),
        notLinked: z.int(),
      })
      .describe('How many trackers match q, whatever status and linked say.'),
  })
  .meta({ id: 'TrackerList' }) satisfies z.ZodType<TrackerList>;

const trackerQuerySchema = z.object({
  ...pageQuery,
  q: searchText
    .optional()
    .describe(
      "Part of the number, the phone number or the vehicle's name. For a dispatcher, only the last 4 digits of the number count.",
    ),
  status: z.enum(TRACKER_STATUSES).optional(),
  linked: flag.optional().describe('Whether the tracker is on a vehicle.'),
});
const historyQuerySchema = z.object(pageQuery);

const setupSchema = z
  .object({
    link: z.url().describe('Shown as a QR code. Traccar Client reads every setting from it.'),
    serverUrl: z.url(),
    number: z.string(),
    accuracy: z.literal('highest'),
    intervalSeconds: z.int(),
    heartbeatSeconds: z.int().describe('How often a parked phone reports.'),
  })
  .meta({ id: 'TrackerSetup' }) satisfies z.ZodType<TrackerSetup>;

const historySchema = pageSchema(
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('vehicle'),
      vehicle: vehicleSchema,
      from: time,
      until: time.nullable().describe('Null while the tracker is on the vehicle.'),
    }),
    z.object({ type: z.literal('numberRenewed'), at: time }),
  ]),
).meta({ id: 'TrackerHistory' }) satisfies z.ZodType<Page<TrackerEvent>>;

const newTrackerSchema = z.object({ phoneNumber: phoneNumberSchema }).meta({ id: 'NewTracker' });
const changesSchema = z
  .object({ phoneNumber: phoneNumberSchema.optional(), faulty: z.boolean().optional() })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'TrackerChanges' });
const linkSchema = z
  .object({ vehicleId: z.uuid().nullable().describe('Null takes the tracker off its vehicle.') })
  .meta({ id: 'TrackerLink' });
const replaceSchema = z
  .object({ trackerId: z.uuid().describe('A tracker that is on no vehicle and not faulty.') })
  .meta({ id: 'TrackerReplacement' });

const INVALID_QUERY = 'A query parameter is invalid. The code is VALIDATION_FAILED.';
const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';
const NOT_FOUND = 'The company has no such tracker.';
const PHONE_TAKEN =
  'Another tracker has the phone number. The code is TRACKER_PHONE_TAKEN, with vehicleName in params when it is on a vehicle.';
const NO_GATEWAY =
  'The GPS gateway did not accept the new number. Nothing changed. The code is GPS_GATEWAY_UNAVAILABLE.';
const Id = () => Param('id', ParseUUIDPipe);

@ApiTags('Trackers')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(
  403,
  'The code is ROLE_NOT_ALLOWED for a dispatcher who changes something or asks for the setup, DEPOT_NOT_ALLOWED for a change outside the own depot, or NO_ACTIVE_COMPANY for a person in no company.',
)
@Controller('trackers')
@UseGuards(CompanyGuard)
// A route is for those who change the fleet, unless it says that everyone may see it.
@AllowRoles(ACCESS.fleet.edit)
// The schemas in @Body and @Query only document the input. parseInput() validates it.
export class TrackersController {
  constructor(private readonly trackers: TrackersService) {}

  @Get()
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({ operationId: 'listTrackers', summary: "The company's trackers, newest first" })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: trackerListSchema })
  @ApiErrorResponse(400, INVALID_QUERY)
  list(
    @CurrentCompany() company: ActiveCompany,
    @Query({ schema: trackerQuerySchema }) query: unknown,
  ): Promise<TrackerList> {
    return this.trackers.list(company, parseInput(trackerQuerySchema, query));
  }

  @Post()
  @ApiOperation({
    operationId: 'createTracker',
    summary: 'Add a phone as a tracker',
    description: 'Makes its number and adds it to the GPS gateway. The tracker is on no vehicle.',
  })
  @ApiResponse({ status: 201, description: 'Added.', standardSchema: trackerSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(409, PHONE_TAKEN)
  @ApiErrorResponse(503, NO_GATEWAY)
  create(
    @CurrentCompany() company: ActiveCompany,
    @Body({ schema: newTrackerSchema }) body: unknown,
  ): Promise<Tracker> {
    return this.trackers.create(company, parseInput(newTrackerSchema, body).phoneNumber);
  }

  @Get(':id')
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({ operationId: 'getTracker', summary: 'One tracker' })
  @ApiResponse({ status: 200, description: 'The tracker.', standardSchema: trackerSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  get(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<Tracker> {
    return this.trackers.get(company, id);
  }

  @Patch(':id')
  @ApiOperation({
    operationId: 'updateTracker',
    summary: 'Change the phone number, or mark as faulty or working',
  })
  @ApiResponse({ status: 200, description: 'Changed.', standardSchema: trackerSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, PHONE_TAKEN)
  update(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: changesSchema }) body: unknown,
  ): Promise<Tracker> {
    return this.trackers.update(company, id, parseInput(changesSchema, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'removeTracker',
    summary: 'Remove a tracker',
    description: 'Its vehicle stops moving on the map. Past positions are kept.',
  })
  @ApiResponse({ status: 204, description: 'Removed. It can be restored.' })
  @ApiErrorResponse(404, NOT_FOUND)
  remove(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.trackers.remove(company, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'restoreTracker',
    summary: 'Undo removing a tracker',
    description: 'It returns to its vehicle, unless another tracker is on that vehicle now.',
  })
  @ApiResponse({ status: 200, description: 'In use again.', standardSchema: trackerSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, PHONE_TAKEN)
  restore(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<Tracker> {
    return this.trackers.restore(company, id);
  }

  @Put(':id/vehicle')
  @ApiOperation({
    operationId: 'linkTracker',
    summary: 'Put the tracker on a vehicle, or take it off',
    description: 'Only reports from now on count for the vehicle.',
  })
  @ApiResponse({ status: 200, description: 'Linked or unlinked.', standardSchema: trackerSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, 'The company has no such tracker or vehicle.')
  @ApiErrorResponse(409, 'The vehicle has another tracker. The code is VEHICLE_HAS_TRACKER.')
  link(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: linkSchema }) body: unknown,
  ): Promise<Tracker> {
    return this.trackers.link(company, id, parseInput(linkSchema, body).vehicleId);
  }

  @Post(':id/replace')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'replaceTracker',
    summary: 'Put another tracker on the vehicle and mark this one as faulty',
  })
  @ApiResponse({ status: 200, description: 'The new tracker.', standardSchema: trackerSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'This tracker is on no vehicle, or the other one is not free.')
  replace(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: replaceSchema }) body: unknown,
  ): Promise<Tracker> {
    return this.trackers.replace(company, id, parseInput(replaceSchema, body).trackerId);
  }

  @Post(':id/renew-number')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'renewTrackerNumber',
    summary: 'Make a new number',
    description: 'The old number stops working at once. The phone needs the new setup code.',
  })
  @ApiResponse({ status: 200, description: 'With the new number.', standardSchema: trackerSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(503, NO_GATEWAY)
  renewNumber(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<Tracker> {
    return this.trackers.renewNumber(company, id);
  }

  @Get(':id/setup')
  @ApiOperation({ operationId: 'getTrackerSetup', summary: 'Settings for the phone app' })
  @ApiResponse({ status: 200, description: 'The settings.', standardSchema: setupSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  setup(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<TrackerSetup> {
    return this.trackers.setup(company, id);
  }

  @Get(':id/history')
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({
    operationId: 'getTrackerHistory',
    summary: 'The vehicles it was on, and when its number was last renewed',
  })
  @ApiResponse({ status: 200, description: 'Newest first.', standardSchema: historySchema })
  @ApiErrorResponse(400, INVALID_QUERY)
  @ApiErrorResponse(404, NOT_FOUND)
  history(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Query({ schema: historyQuerySchema }) query: unknown,
  ): Promise<Page<TrackerEvent>> {
    return this.trackers.history(company, id, parseInput(historyQuerySchema, query));
  }
}
