import { ApiError, errorBody } from './api-error';

type Request = {
  /** POST when there is a body, otherwise GET. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Leaves out what is undefined, and repeats the name for each value of a list. */
  query?: Record<string, string | number | boolean | string[] | undefined>;
  /** Sent as JSON, or as it is when it is FormData. */
  body?: object;
  signal?: AbortSignal;
};

/** The address of something in the API, for a link or an image. */
export const apiUrl = (path: string): string => `/api/v1${path}`;

/** Calls the API at this page's own address. Throws an ApiError for an error answer. */
export async function api<T = void>(
  path: string,
  { method, query = {}, body, signal }: Request = {},
): Promise<T> {
  const search = new URLSearchParams(
    Object.entries(query).flatMap(([name, value]) =>
      value === undefined ? [] : [value].flat().map((each) => [name, String(each)]),
    ),
  );
  const response = await fetch(`${apiUrl(path)}${search.size > 0 ? `?${search}` : ''}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    signal,
    // The browser sets the type of FormData itself, with the boundary between its parts.
    ...(body instanceof FormData
      ? { body }
      : body && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
  });
  const data = (await response.json().catch(() => undefined)) as unknown;
  if (!response.ok) throw new ApiError(response.status, errorBody(data));
  return data as T;
}
