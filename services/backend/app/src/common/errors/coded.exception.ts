import { HttpException } from '@nestjs/common';
import type { ErrorCode, ErrorParams } from '@tracker/types/errors';

/** An error the frontend must tell apart from others with the same status. */
export class CodedException extends HttpException {
  constructor(
    status: number,
    readonly code: ErrorCode,
    message: string,
    readonly params: ErrorParams = {},
  ) {
    super(message, status);
  }
}
