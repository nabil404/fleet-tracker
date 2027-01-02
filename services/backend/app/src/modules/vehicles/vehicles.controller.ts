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
  Post,
  Put,
  Query,
  UseGuards,
  type StreamableFile,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ACCESS } from '@tracker/types/access';
import type { Page } from '@tracker/types/pagination';
import type {
  DriverOfVehicle,
  Maintenance,
  VehicleDetails,
  VehicleList,
  VehicleTrip,
} from '@tracker/types/vehicles';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { pageQuery } from '@/common/pagination/pagination';
import { SESSION_SCHEME } from '@/openapi';
import { AllowRoles, CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import { FileBytes, TakesOneFile } from '../files/one-file.interceptor';
import {
  maintenanceListSchema,
  newMaintenanceSchema,
  newVehicleSchema,
  nextNameQuerySchema,
  nextNameSchema,
  paperKindSchema,
  vehicleChangesSchema,
  vehicleDetailsSchema,
  vehicleDriversSchema,
  vehicleTripsSchema,
  vehicleListSchema,
  vehicleQuerySchema,
} from './fleet-vehicle.schema';
import { VehiclesService } from './vehicles.service';

const historyQuerySchema = z.object(pageQuery);
const paperParamsSchema = z.object({ kind: paperKindSchema });

const INVALID_QUERY = 'A query parameter is invalid. The code is VALIDATION_FAILED.';
const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';
const NOT_FOUND = 'The company has no such vehicle.';
const NOTHING_NAMED = 'The company has no such vehicle, depot, driver or tracker.';
const PLATE_TAKEN = 'VEHICLE_PLATE_TAKEN, with vehicleName in params';
const TRACKER_TAKEN = 'A tracker that is not free has no code of its own.';
const Id = () => Param('id', ParseUUIDPipe);

@ApiTags('Vehicles')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(
  403,
  'The code is ROLE_NOT_ALLOWED for a dispatcher who changes something, DEPOT_NOT_ALLOWED for a change outside the own depot, or NO_ACTIVE_COMPANY for a person in no company.',
)
@Controller('vehicles')
@UseGuards(CompanyGuard)
// Every role may read vehicles, so each route that changes one needs @AllowRoles.
// The schemas in @Body and @Query only document the input. parseInput() validates it.
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  @ApiOperation({ operationId: 'listVehicles', summary: "The company's vehicles, by name" })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: vehicleListSchema })
  @ApiErrorResponse(400, INVALID_QUERY)
  list(
    @CurrentCompany() company: ActiveCompany,
    @Query({ schema: vehicleQuerySchema }) query: unknown,
  ): Promise<VehicleList> {
    return this.vehicles.list(company, parseInput(vehicleQuerySchema, query));
  }

  @Post()
  @AllowRoles(ACCESS.fleet.edit)
  @ApiOperation({
    operationId: 'createVehicle',
    summary: 'Add a vehicle',
    description: 'Can also set its papers, usual driver and tracker. Saves everything or nothing.',
  })
  @ApiResponse({ status: 201, description: 'Added.', standardSchema: vehicleDetailsSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, 'The company has no such depot, driver or tracker.')
  @ApiErrorResponse(409, `The code is VEHICLE_NAME_TAKEN, or ${PLATE_TAKEN}. ${TRACKER_TAKEN}`)
  create(
    @CurrentCompany() company: ActiveCompany,
    @Body({ schema: newVehicleSchema }) body: unknown,
  ): Promise<VehicleDetails> {
    return this.vehicles.create(company, parseInput(newVehicleSchema, body));
  }

  @Get('next-name')
  @AllowRoles(ACCESS.fleet.edit)
  @ApiOperation({ operationId: 'suggestVehicleName', summary: 'An ID for a new vehicle' })
  @ApiResponse({ status: 200, description: 'A free one.', standardSchema: nextNameSchema })
  @ApiErrorResponse(400, INVALID_QUERY)
  async nextName(
    @CurrentCompany() company: ActiveCompany,
    @Query({ schema: nextNameQuerySchema }) query: unknown,
  ): Promise<{ name: string }> {
    const { type } = parseInput(nextNameQuerySchema, query);
    return { name: await this.vehicles.nextName(company.id, type) };
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getVehicle', summary: 'One vehicle, with its distance today' })
  @ApiResponse({ status: 200, description: 'The vehicle.', standardSchema: vehicleDetailsSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  get(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<VehicleDetails> {
    return this.vehicles.get(company, id);
  }

  @Patch(':id')
  @AllowRoles(ACCESS.fleet.edit)
  @ApiOperation({
    operationId: 'updateVehicle',
    summary: 'Change the details, papers, usual driver or tracker',
    description: 'Saves everything or nothing. The name cannot be changed.',
  })
  @ApiResponse({ status: 200, description: 'Changed.', standardSchema: vehicleDetailsSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOTHING_NAMED)
  @ApiErrorResponse(409, `The code is ${PLATE_TAKEN}. ${TRACKER_TAKEN}`)
  update(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: vehicleChangesSchema }) body: unknown,
  ): Promise<VehicleDetails> {
    return this.vehicles.update(company, id, parseInput(vehicleChangesSchema, body));
  }

  @Delete(':id')
  @AllowRoles(ACCESS.fleet.edit)
  @HttpCode(204)
  @ApiOperation({
    operationId: 'removeVehicle',
    summary: 'Remove a vehicle',
    description:
      'Its tracker becomes free, and its open trips need another vehicle. Past positions and trips are kept.',
  })
  @ApiResponse({ status: 204, description: 'Removed. It can be restored.' })
  @ApiErrorResponse(404, NOT_FOUND)
  remove(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.vehicles.remove(company, id);
  }

  @Post(':id/restore')
  @AllowRoles(ACCESS.fleet.edit)
  @HttpCode(200)
  @ApiOperation({
    operationId: 'restoreVehicle',
    summary: 'Undo removing a vehicle',
    description: 'Its tracker returns, unless it is on another vehicle by now.',
  })
  @ApiResponse({ status: 200, description: 'In use again.', standardSchema: vehicleDetailsSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(
    409,
    `The code is VEHICLE_NAME_TAKEN, ${PLATE_TAKEN}, or DEPOT_REMOVED, with depotName.`,
  )
  restore(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<VehicleDetails> {
    return this.vehicles.restore(company, id);
  }

  @Get(':id/trips')
  @ApiOperation({ operationId: 'getVehicleTrips', summary: 'The trips of the vehicle' })
  @ApiResponse({
    status: 200,
    description: 'The planned ones, the next first, then those that have left, the latest first.',
    standardSchema: vehicleTripsSchema,
  })
  @ApiErrorResponse(400, INVALID_QUERY)
  @ApiErrorResponse(404, NOT_FOUND)
  trips(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Query({ schema: historyQuerySchema }) query: unknown,
  ): Promise<Page<VehicleTrip>> {
    return this.vehicles.trips(company.id, id, parseInput(historyQuerySchema, query));
  }

  @Get(':id/drivers')
  @ApiOperation({ operationId: 'getVehicleDrivers', summary: 'Who drove the vehicle' })
  @ApiResponse({
    status: 200,
    description: 'One row for each trip that has left: the one on the road, then the latest.',
    standardSchema: vehicleDriversSchema,
  })
  @ApiErrorResponse(400, INVALID_QUERY)
  @ApiErrorResponse(404, NOT_FOUND)
  drivers(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Query({ schema: historyQuerySchema }) query: unknown,
  ): Promise<Page<DriverOfVehicle>> {
    return this.vehicles.drivers(company.id, id, parseInput(historyQuerySchema, query));
  }

  @Get(':id/maintenance')
  @ApiOperation({ operationId: 'getVehicleMaintenance', summary: 'Its times in the workshop' })
  @ApiResponse({ status: 200, description: 'Newest first.', standardSchema: maintenanceListSchema })
  @ApiErrorResponse(400, INVALID_QUERY)
  @ApiErrorResponse(404, NOT_FOUND)
  maintenance(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Query({ schema: historyQuerySchema }) query: unknown,
  ): Promise<Page<Maintenance>> {
    return this.vehicles.maintenance(company.id, id, parseInput(historyQuerySchema, query));
  }

  @Post(':id/maintenance')
  @AllowRoles(ACCESS.fleet.edit)
  @HttpCode(200)
  @ApiOperation({
    operationId: 'sendVehicleToMaintenance',
    summary: 'Send the vehicle to the workshop',
    description: 'Its tracker stays on. Its trips do not change.',
  })
  @ApiResponse({
    status: 200,
    description: 'In maintenance.',
    standardSchema: vehicleDetailsSchema,
  })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, 'It is there already. The code is VEHICLE_IN_MAINTENANCE.')
  sendToMaintenance(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: newMaintenanceSchema }) body: unknown,
  ): Promise<VehicleDetails> {
    const input = parseInput(newMaintenanceSchema, body);
    return this.vehicles.sendToMaintenance(company, id, input);
  }

  @Post(':id/return-to-service')
  @AllowRoles(ACCESS.fleet.edit)
  @HttpCode(200)
  @ApiOperation({
    operationId: 'returnVehicleToService',
    summary: 'The vehicle is back from the workshop',
    description: 'Does nothing for a vehicle that was not there.',
  })
  @ApiResponse({ status: 200, description: 'In service.', standardSchema: vehicleDetailsSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  returnToService(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
  ): Promise<VehicleDetails> {
    return this.vehicles.returnToService(company, id);
  }

  @Put(':id/papers/:kind/file')
  @AllowRoles(ACCESS.fleet.edit)
  @ApiOperation({ operationId: 'setPaperFile', summary: 'Add or replace the scan of a paper' })
  @ApiParam({ name: 'kind', enum: paperKindSchema.options })
  @TakesOneFile('JPEG, PNG, WebP or PDF, up to 10 MB.')
  @ApiResponse({ status: 200, description: 'Stored.', standardSchema: vehicleDetailsSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  setPaperFile(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Param() params: unknown,
    @FileBytes() bytes: Buffer,
  ): Promise<VehicleDetails> {
    const { kind } = parseInput(paperParamsSchema, params);
    return this.vehicles.setPaperFile(company, id, kind, bytes);
  }

  @Get(':id/papers/:kind/file')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ operationId: 'getPaperFile', summary: 'The scan of a paper' })
  @ApiParam({ name: 'kind', enum: paperKindSchema.options })
  @ApiProduces('image/webp', 'application/pdf')
  @ApiResponse({
    status: 200,
    description: 'The picture, or a PDF as a download.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiErrorResponse(400, 'There is no such kind of paper. The code is VALIDATION_FAILED.')
  @ApiErrorResponse(404, 'The company has no such vehicle, or the paper has no scan.')
  @ApiErrorResponse(503, 'The storage did not answer. The code is STORAGE_UNAVAILABLE.')
  paperFile(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Param() params: unknown,
  ): Promise<StreamableFile> {
    const { kind } = parseInput(paperParamsSchema, params);
    return this.vehicles.openPaperFile(company.id, id, kind);
  }

  @Delete(':id/papers/:kind/file')
  @AllowRoles(ACCESS.fleet.edit)
  @HttpCode(204)
  @ApiOperation({
    operationId: 'removePaperFile',
    summary: 'Remove the scan of a paper',
    description: 'The date it expires stays.',
  })
  @ApiParam({ name: 'kind', enum: paperKindSchema.options })
  @ApiResponse({ status: 204, description: 'The paper has no scan.' })
  @ApiErrorResponse(400, 'There is no such kind of paper. The code is VALIDATION_FAILED.')
  @ApiErrorResponse(404, NOT_FOUND)
  removePaperFile(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Param() params: unknown,
  ): Promise<void> {
    const { kind } = parseInput(paperParamsSchema, params);
    return this.vehicles.removePaperFile(company, id, kind);
  }
}
