import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  ServiceUnavailableException,
  UseGuards,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ValidationFailedException } from '@/common/errors/validation-failed.exception.js';
import { IngestSecretGuard } from './ingest-secret.guard.js';
import type { ParseResult } from './interfaces/telemetry-source.interface.js';
import { SourcesService } from './sources.service.js';

@Controller({ path: 'telemetry', version: VERSION_NEUTRAL })
export class TelemetryController {
  private readonly logger = new Logger(TelemetryController.name);

  constructor(private readonly sources: SourcesService) {}

  @Post()
  @HttpCode(202)
  @UseGuards(IngestSecretGuard)
  async receive(@Body() body: unknown): Promise<void> {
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
