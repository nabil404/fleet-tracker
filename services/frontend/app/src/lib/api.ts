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

/** Calls the API at this page's own address. Throws an ApiError for an error answer. */
export async function api<T = void>(
  path: string,
  { body, signal }: { body?: object; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    signal,
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const data = (await response.json().catch(() => undefined)) as unknown;
  if (!response.ok) throw new ApiError(response.status, envelope(data));
  return data as T;
}

/** Not every error has our body: a proxy or a rate limit answers in its own way. */
function envelope(data: unknown): ErrorResponse['error'] | undefined {
  const error = (data as Partial<ErrorResponse> | undefined)?.error;
  return typeof error?.code === 'string' ? error : undefined;
}
