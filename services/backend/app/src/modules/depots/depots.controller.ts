import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Depot } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { pageQuery, pageSchema } from '@/common/pagination/pagination';
import { SESSION_SCHEME } from '@/openapi';
import { AllowRoles, CompanyGuard, CurrentCompany, MANAGERS } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';
import { depotSchema } from './depot.schema';
import { DepotsService } from './depots.service';

const depotListSchema = pageSchema(depotSchema).meta({ id: 'DepotList' }) satisfies z.ZodType<
  Page<Depot>
>;
const depotQuerySchema = z.object(pageQuery);
const depotNameSchema = z
  .object({ name: z.string().trim().min(1).max(100) })
  .meta({ id: 'DepotName' });

const INVALID = 'The body is invalid. The code is VALIDATION_FAILED.';
const NAME_TAKEN = 'Another depot has this name. The code is DEPOT_NAME_TAKEN.';

@ApiTags('Depots')
@ApiSecurity(SESSION_SCHEME)
@ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
@ApiErrorResponse(
  403,
  'The code is ROLE_NOT_ALLOWED for a change by a viewer, or NO_ACTIVE_COMPANY for a person in no company.',
)
@Controller('depots')
@UseGuards(CompanyGuard)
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
  ): Promise<Page<Depot>> {
    return this.depots.list(company.id, parseInput(depotQuerySchema, query));
  }

  @Post()
  @AllowRoles(MANAGERS)
  @ApiOperation({ operationId: 'createDepot', summary: 'Add a depot' })
  @ApiResponse({ status: 201, description: 'Added.', standardSchema: depotSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(409, NAME_TAKEN)
  create(
    @CurrentCompany() company: ActiveCompany,
    @Body({ schema: depotNameSchema }) body: unknown,
  ): Promise<Depot> {
    return this.depots.create(company.id, parseInput(depotNameSchema, body).name);
  }

  @Patch(':id')
  @AllowRoles(MANAGERS)
  @ApiOperation({
    operationId: 'renameDepot',
    summary: 'Rename a depot',
    description: 'Its vehicles and drivers show the new name.',
  })
  @ApiResponse({ status: 200, description: 'Renamed.', standardSchema: depotSchema })
  @ApiErrorResponse(400, INVALID)
  @ApiErrorResponse(404, 'The company has no such depot.')
  @ApiErrorResponse(409, NAME_TAKEN)
  rename(
    @CurrentCompany() company: ActiveCompany,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: depotNameSchema }) body: unknown,
  ): Promise<Depot> {
    return this.depots.rename(company.id, id, parseInput(depotNameSchema, body).name);
  }
}
