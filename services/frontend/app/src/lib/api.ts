import { ApiError, errorBody } from './api-error';

type Request = {
  /** POST when there is a body, otherwise GET. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Leaves out what is undefined. */
  query?: Record<string, string | number | boolean | undefined>;
  body?: object;
  signal?: AbortSignal;
};

/** Calls the API at this page's own address. Throws an ApiError for an error answer. */
export async function api<T = void>(
  path: string,
  { method, query = {}, body, signal }: Request = {},
): Promise<T> {
  const given = Object.entries(query).filter(([, value]) => value !== undefined);
  const search = new URLSearchParams(given.map(([name, value]) => [name, String(value)]));
  const response = await fetch(`/api/v1${path}${search.size > 0 ? `?${search}` : ''}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    signal,
    ...(body && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const data = (await response.json().catch(() => undefined)) as unknown;
  if (!response.ok) throw new ApiError(response.status, errorBody(data));
  return data as T;
}
