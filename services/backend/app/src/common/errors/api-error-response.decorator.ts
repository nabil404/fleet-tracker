import { ApiResponse } from '@nestjs/swagger';
import type { ErrorResponse } from '@tracker/types/errors';
import { errorResponseSchema } from './error-response.schema';

/** Documents an error status. Every error has the same body. */
export const ApiErrorResponse = (status: number, description: string, example?: ErrorResponse) =>
  ApiResponse({ status, description, standardSchema: errorResponseSchema, example });
