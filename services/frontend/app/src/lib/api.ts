import { ApiError, errorBody } from './api-error';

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
  if (!response.ok) throw new ApiError(response.status, errorBody(data));
  return data as T;
}
