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
import type { DepotDetails } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { SESSION_SCHEME } from '@/openapi';
import { AllowRoles, CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import {
  depotChangesSchema,
  depotDetailsSchema,
  depotListSchema,
  depotQuerySchema,
  newDepotSchema,
} from './depot.schema';
import { DepotsService } from './depots.service';

const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';
const NOT_FOUND = 'The company has no such depot.';
const NAME_TAKEN = 'Another depot has this name. The code is DEPOT_NAME_TAKEN.';
const Id = () => Param('id', ParseUUIDPipe);

@ApiTags('Depots')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(
  403,
  'The code is ROLE_NOT_ALLOWED for a change by anyone but an admin, or NO_ACTIVE_COMPANY for a person in no company.',
)
@Controller('depots')
@UseGuards(CompanyGuard)
// Every role may see depots, so each route that changes one needs @AllowRoles.
// The schemas in @Body and @Query only document the input. parseInput() validates it.
export class DepotsController {
  constructor(private readonly depots: DepotsService) {}

  @Get()
  @ApiOperation({ operationId: 'listDepots', summary: "The company's depots, by name" })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: depotListSchema })
  @ApiErrorResponse(400, 'A query parameter is invalid. The code is VALIDATION_FAILED.')
  list(
    @CurrentCompany() company: ActiveCompany,
    @Query({ schema: depotQuerySchema }) query: unknown,
  ): Promise<Page<DepotDetails>> {
    return this.depots.list(company.id, parseInput(depotQuerySchema, query));
  }

  @Post()
  @AllowRoles(ACCESS.depots.edit)
  @ApiOperation({ operationId: 'createDepot', summary: 'Add a depot' })
  @ApiResponse({ status: 201, description: 'Added.', standardSchema: depotDetailsSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(409, NAME_TAKEN)
  create(
    @CurrentCompany() company: ActiveCompany,
    @Body({ schema: newDepotSchema }) body: unknown,
  ): Promise<DepotDetails> {
    return this.depots.create(company.id, parseInput(newDepotSchema, body));
  }

  @Get(':id')
  @ApiOperation({ operationId: 'getDepot', summary: 'One depot' })
  @ApiResponse({ status: 200, description: 'The depot.', standardSchema: depotDetailsSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  get(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<DepotDetails> {
    return this.depots.get(company.id, id);
  }

  @Patch(':id')
  @AllowRoles(ACCESS.depots.edit)
  @ApiOperation({
    operationId: 'updateDepot',
    summary: 'Change the name, address or location',
    description: 'Its vehicles and drivers show the new name.',
  })
  @ApiResponse({ status: 200, description: 'Changed.', standardSchema: depotDetailsSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, NAME_TAKEN)
  update(
    @CurrentCompany() company: ActiveCompany,
    @Id() id: string,
    @Body({ schema: depotChangesSchema }) body: unknown,
  ): Promise<DepotDetails> {
    return this.depots.update(company.id, id, parseInput(depotChangesSchema, body));
  }

  @Delete(':id')
  @AllowRoles(ACCESS.depots.edit)
  @HttpCode(204)
  @ApiOperation({
    operationId: 'removeDepot',
    summary: 'Remove a depot',
    description: 'Move its vehicles, drivers and people to another depot first.',
  })
  @ApiResponse({ status: 204, description: 'Removed. It can be restored.' })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(
    409,
    'Vehicles, drivers or people belong to it. The code is DEPOT_IN_USE, with vehicleCount, driverCount and memberCount in params.',
  )
  remove(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<void> {
    return this.depots.remove(company.id, id);
  }

  @Post(':id/restore')
  @AllowRoles(ACCESS.depots.edit)
  @HttpCode(200)
  @ApiOperation({ operationId: 'restoreDepot', summary: 'Undo removing a depot' })
  @ApiResponse({ status: 200, description: 'In use again.', standardSchema: depotDetailsSchema })
  @ApiErrorResponse(404, NOT_FOUND)
  @ApiErrorResponse(409, NAME_TAKEN)
  restore(@CurrentCompany() company: ActiveCompany, @Id() id: string): Promise<DepotDetails> {
    return this.depots.restore(company.id, id);
  }
}
