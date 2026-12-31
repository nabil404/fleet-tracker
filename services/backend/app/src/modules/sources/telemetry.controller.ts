import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ApiErrorResponse } from '@/common/errors/api-error-response.decorator';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception';
import { INGEST_SECRET_SCHEME } from '@/openapi';
import { traccarPayloadSchema } from './adapters/traccar-payload';
import { IngestSecretGuard } from './ingest-secret.guard';
import type { ParseResult } from './interfaces/telemetry-source.interface';
import { SourcesService } from './sources.service';

@ApiTags('Ingestion')
@Controller('telemetry')
// Traccar has no session. IngestSecretGuard checks it instead.
@AllowAnonymous()
export class TelemetryController {
  private readonly logger = new Logger(TelemetryController.name);

  constructor(private readonly sources: SourcesService) {}

  @Post()
  @HttpCode(202)
  @UseGuards(IngestSecretGuard)
  @ApiSecurity(INGEST_SECRET_SCHEME)
  @ApiOperation({ operationId: 'receiveTelemetry', summary: 'Queue a report forwarded by Traccar' })
  @ApiResponse({
    status: 202,
    description:
      'The report is queued, or refused because it is from the future. The body is empty.',
  })
  @ApiErrorResponse(
    400,
    'The payload is invalid. The code is VALIDATION_FAILED, with the invalid fields, or HTTP_400 when the body is not valid JSON.',
    {
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        params: {},
        fields: {
          'position.latitude': [
            {
              code: 'MAX_VALUE',
              message: 'Too big: expected number to be <=90',
              params: { max: 90 },
            },
          ],
        },
      },
    },
  )
  @ApiErrorResponse(401, 'The secret is missing or wrong.')
  @ApiErrorResponse(503, 'Redis did not accept the report. Send it again.')
  // The schema only documents the body. The adapter validates it.
  async receive(@Body({ schema: traccarPayloadSchema }) body: unknown): Promise<void> {
    let result: ParseResult;
    try {
      result = await this.sources.receive(body);
    } catch (error) {
      this.logger.error(`Could not queue a report: ${(error as Error).message}`);
      // An error status makes Traccar try again.
      throw new ServiceUnavailableException();
    }
    // A refused report still gets a 202, or Traccar would send it again.
    if (result.outcome === 'invalid') {
      throw new ValidationFailedException(result.fields);
    }
  }
}
