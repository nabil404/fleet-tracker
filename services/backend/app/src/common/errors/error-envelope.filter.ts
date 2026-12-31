import { Catch, HttpException, Logger, type ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { ErrorResponse } from '@tracker/types/errors';
import { CodedException } from './coded.exception';
import { ValidationFailedException } from './validation-failed.exception';

/** Gives every REST error the same body, whatever threw it. */
@Catch()
export class ErrorEnvelopeFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(ErrorEnvelopeFilter.name);

  override catch(exception: unknown, host: ArgumentsHost): void {
    const { status, body } = this.describe(exception);
    super.catch(new HttpException(body, status), host);
  }

  private describe(exception: unknown): { status: number; body: ErrorResponse } {
    if (exception instanceof ValidationFailedException) {
      const { message, fields } = exception;
      return {
        status: exception.getStatus(),
        body: { error: { code: 'VALIDATION_FAILED', message, params: {}, fields } },
      };
    }
    if (exception instanceof CodedException) {
      const { code, message, params } = exception;
      return { status: exception.getStatus(), body: { error: { code, message, params } } };
    }
    if (exception instanceof HttpException) {
      return withoutOwnCode(exception.getStatus(), exception.message);
    }
    // Express throws these, for example when a body is too large.
    if (this.isHttpError(exception) && exception.statusCode < 500) {
      return withoutOwnCode(exception.statusCode, exception.message);
    }
    // The client must not see what went wrong, so the log is the only record.
    this.logger.error(exception);
    return withoutOwnCode(500, 'Internal server error');
  }
}

function withoutOwnCode(status: number, message: string): { status: number; body: ErrorResponse } {
  return { status, body: { error: { code: `HTTP_${status}`, message, params: {} } } };
}
