import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Page } from '@tracker/types/pagination';
import type { Vehicle } from '@tracker/types/trackers';
import { and, asc, eq, exists, isNull, not, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { parseInput } from '@/common/errors/parse-input';
import { flag, offsetOf, pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';
import { DB, type Database } from '@/db/database';
import { trackerAssignments, vehicles } from '@/db/schema';
import { withCompany } from '@/db/with-company';
import { SESSION_SCHEME } from '@/openapi';
import { CompanyGuard, CurrentCompany } from '../company/company.guard';
import type { ActiveCompany } from '../company/memberships';

export const vehicleSchema = z
  .object({ id: z.uuid(), name: z.string() })
  .meta({ id: 'Vehicle' }) satisfies z.ZodType<Vehicle>;

const vehicleListSchema = pageSchema(vehicleSchema).meta({ id: 'VehicleList' }) satisfies z.ZodType<
  Page<Vehicle>
>;

const vehicleQuerySchema = z.object({
  ...pageQuery,
  q: searchText.optional().describe('Part of the name.'),
  hasTracker: flag.optional().describe('Whether a tracker is on the vehicle now.'),
});

@ApiTags('Vehicles')
@ApiSecurity(SESSION_SCHEME)
@Controller('vehicles')
@UseGuards(CompanyGuard)
export class VehiclesController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Get()
  @ApiOperation({ operationId: 'listVehicles', summary: "The company's vehicles, by name" })
  @ApiResponse({ status: 200, description: 'One page.', standardSchema: vehicleListSchema })
  @ApiErrorResponse(400, 'A query parameter is invalid. The code is VALIDATION_FAILED.')
  @ApiErrorResponse(401, 'There is no session. The code is AUTH_UNAUTHENTICATED.')
  @ApiErrorResponse(403, 'The person is in no company. The code is NO_ACTIVE_COMPANY.')
  // The schema only documents the query. parseInput() validates it.
  async list(
    @CurrentCompany() { id: companyId }: ActiveCompany,
    @Query({ schema: vehicleQuerySchema }) query: unknown,
  ): Promise<Page<Vehicle>> {
    const request = parseInput(vehicleQuerySchema, query);
    const { page, limit, q, hasTracker } = request;
    return withCompany(this.db, companyId, async (tx) => {
      const tracked = exists(
        tx
          .select({ one: sql`1` })
          .from(trackerAssignments)
          .where(
            and(
              eq(trackerAssignments.companyId, companyId),
              eq(trackerAssignments.vehicleId, vehicles.id),
              isNull(trackerAssignments.endsAt),
            ),
          ),
      );
      const where = and(
        eq(vehicles.companyId, companyId),
        q ? sql`strpos(lower(${vehicles.name}), lower(${q})) > 0` : undefined,
        hasTracker === undefined ? undefined : hasTracker ? tracked : not(tracked),
      );
      const data = await tx
        .select({ id: vehicles.id, name: vehicles.name })
        .from(vehicles)
        .where(where)
        .orderBy(asc(vehicles.name), asc(vehicles.id))
        .limit(limit)
        .offset(offsetOf(request));
      return { data, pagination: { page, limit, total: await tx.$count(vehicles, where) } };
    });
  }
}
