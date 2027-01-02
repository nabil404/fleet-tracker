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
import { ApiOperation, ApiProduces, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { ACCESS } from '@tracker/types/access';
import type { Driver, DriverList, DriverTrip, DriverVehicle } from '@tracker/types/drivers';
import type { Page } from '@tracker/types/pagination';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { pageQuery } from '@/common/pagination/pagination';
import { SESSION_SCHEME } from '@/openapi';
import { AllowRoles, CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import { FileBytes, TakesOneFile } from '../files/one-file.interceptor';
import {
  driverChangesSchema,
  driverListSchema,
  driverQuerySchema,
  driverSchema,
  driverTripsSchema,
  driverVehiclesSchema,
  newDriverSchema,
} from './driver.schema';
import { DriversService } from './drivers.service';

const historyQuerySchema = z.object(pageQuery);

const INVALID_QUERY = 'A query parameter is invalid. The code is VALIDATION_FAILED.';
const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';
const NOT_FOUND = 'The company has no such driver.';
const NOTHING_NAMED = 'The company has no such driver, depot or vehicle.';
const PHONE_TAKEN = 'DRIVER_PHONE_TAKEN, with driverName in params';
const CONFLICT = `The code is ${PHONE_TAKEN}.`;
const Id = () => Param('id', ParseUUIDPipe);

@ApiTags('Drivers')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(
  403,
  'The code is ROLE_NOT_ALLOWED for a dispatcher who changes something, DEPOT_NOT_ALLOWED for a change outside the own depot, or NO_ACTIVE_COMPANY for a person in no company.',
)
@Controller('drivers')
@UseGuards(CompanyGuard)
// A route is for those who change the fleet, unless it says that everyone may see it.
@AllowRoles(ACCESS.fleet.edit)
// The schemas in @Body and @Query only document the input. parseInput() validates it.
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({ operationId: 'listDrivers', summary: "The company's drivers, by name" })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: driverListSchema })
  @ApiErrorResponse(400, INVALID_QUERY)
  list(
    @CurrentCompany() company: ActiveCompany,
    @Query({ schema: driverQuerySchema }) query: unknown,
  ): Promise<DriverList> {
    return this.drivers.list(company.id, parseInput(driverQuerySchema, query));
  }

  @Post()
  @ApiOperation({ operationId: 'createDriver', summary: 'Add a driver' })
  @ApiResponse({ status: 201, description: 'Added.', standardSchema: driverSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, 'The company has no such depot or vehicle.')
  @ApiErrorResponse(409, CONFLICT)
  create(
    @CurrentCompany() company: ActiveCompany,
    @Body({ schema: newDriverSchema }) body: unknown,
  ): Promise<Driver> {
    return this.drivers.create(company, parseInput(newDriverSchema, body));
  }

  @Get(':id')
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({ operationId: 'getDriver', summary: 'One driver' })
  @ApiResponse({ status: 200, description: 'The driver.', standardSchema: driverSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  get(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<Driver> {
    return this.drivers.get(company.id, id);
  }

  @Patch(':id')
  @ApiOperation({
    operationId: 'updateDriver',
    summary: 'Change the details, the usual vehicle, or whether the driver is away',
  })
  @ApiResponse({ status: 200, description: 'Changed.', standardSchema: driverSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOTHING_NAMED)
  @ApiErrorResponse(409, CONFLICT)
  update(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: driverChangesSchema }) body: unknown,
  ): Promise<Driver> {
    return this.drivers.update(company, id, parseInput(driverChangesSchema, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'removeDriver',
    summary: 'Remove a driver',
    description: 'Their open trips need another driver. Past trips are kept.',
  })
  @ApiResponse({ status: 204, description: 'Removed. They can be restored.' })
  @ApiErrorResponse(404, NOT_FOUND)
  remove(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.drivers.remove(company, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'restoreDriver',
    summary: 'Undo removing a driver',
    description:
      'They are the usual driver of their vehicle again, unless it has another one by now.',
  })
  @ApiResponse({ status: 200, description: 'In use again.', standardSchema: driverSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, `The code is ${PHONE_TAKEN}, or DEPOT_REMOVED, with depotName.`)
  restore(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<Driver> {
    return this.drivers.restore(company, id);
  }

  @Get(':id/trips')
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({ operationId: 'getDriverTrips', summary: 'The trips of the driver' })
  @ApiResponse({
    status: 200,
    description: 'The planned ones, the next first, then those that have left, the latest first.',
    standardSchema: driverTripsSchema,
  })
  @ApiErrorResponse(400, INVALID_QUERY)
  @ApiErrorResponse(404, NOT_FOUND)
  trips(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Query({ schema: historyQuerySchema }) query: unknown,
  ): Promise<Page<DriverTrip>> {
    return this.drivers.trips(company.id, id, parseInput(historyQuerySchema, query));
  }

  @Get(':id/vehicles')
  @AllowRoles(ACCESS.fleet.view)
  @ApiOperation({ operationId: 'getDriverVehicles', summary: 'The vehicles the driver drove' })
  @ApiResponse({
    status: 200,
    description: 'One row for each trip that has left: the one on the road, then the latest.',
    standardSchema: driverVehiclesSchema,
  })
  @ApiErrorResponse(400, INVALID_QUERY)
  @ApiErrorResponse(404, NOT_FOUND)
  vehicles(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Query({ schema: historyQuerySchema }) query: unknown,
  ): Promise<Page<DriverVehicle>> {
    return this.drivers.vehicles(company.id, id, parseInput(historyQuerySchema, query));
  }

  @Put(':id/photo')
  @ApiOperation({
    operationId: 'setDriverPhoto',
    summary: 'Add or replace the photo',
    description: 'It is stored as a square of 512 pixels, without the place it was taken.',
  })
  @TakesOneFile('JPEG, PNG or WebP, up to 10 MB.')
  @ApiResponse({ status: 200, description: 'Stored.', standardSchema: driverSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  setPhoto(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @FileBytes() bytes: Buffer,
  ): Promise<Driver> {
    return this.drivers.setPhoto(company, id, bytes);
  }

  @Get(':id/photo')
  @AllowRoles(ACCESS.fleet.view)
  // For this browser only. A new photo has a new address.
  @Header('Cache-Control', 'private, max-age=86400')
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOperation({ operationId: 'getDriverPhoto', summary: 'The photo' })
  @ApiProduces('image/webp')
  @ApiResponse({
    status: 200,
    description: 'The picture.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiErrorResponse(404, 'The company has no such driver, or they have no photo.')
  @ApiErrorResponse(503, 'The storage did not answer. The code is STORAGE_UNAVAILABLE.')
  photo(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<StreamableFile> {
    return this.drivers.openPhoto(company.id, id);
  }

  @Delete(':id/photo')
  @HttpCode(204)
  @ApiOperation({ operationId: 'removeDriverPhoto', summary: 'Remove the photo' })
  @ApiResponse({ status: 204, description: 'The driver has no photo.' })
  @ApiErrorResponse(404, NOT_FOUND)
  removePhoto(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.drivers.removePhoto(company, id);
  }
}
