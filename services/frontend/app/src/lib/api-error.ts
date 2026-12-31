import type { ErrorCode, ErrorParams, ErrorResponse, FieldErrors } from '@tracker/types/errors';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly params: ErrorParams;
  readonly fields: FieldErrors;

  constructor(status: number, error?: ErrorResponse['error']) {
    super(error?.message ?? `The API answered ${status}`);
    this.status = status;
    this.code = error?.code ?? `HTTP_${status}`;
    this.params = error?.params ?? {};
    this.fields = error?.fields ?? {};
  }
}

/** Not every error has our body: a proxy or a rate limit answers in its own way. */
export function errorBody(data: unknown): ErrorResponse['error'] | undefined {
  const error = (data as Partial<ErrorResponse> | undefined)?.error;
  return typeof error?.code === 'string' ? error : undefined;
}
