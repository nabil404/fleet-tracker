import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../api';

const answer = (status: number, body: BodyInit | null) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status })));
afterEach(() => vi.unstubAllGlobals());

it('throws the code, params and fields of an error', async () => {
  const error = {
    code: 'AUTH_INVALID_CREDENTIALS',
    message: 'Wrong',
    params: { triesLeft: 2 },
  };
  answer(401, JSON.stringify({ error }));
  await expect(api('/me')).rejects.toMatchObject({ status: 401, ...error, fields: {} });
});

it.each([
  ['a proxy page', '<html>Bad gateway</html>'],
  ['the rate limit', JSON.stringify({ message: 'Too many requests' })],
  ['nothing', null],
])('uses the status when the answer is %s', async (_, body) => {
  answer(502, body);
  await expect(api('/me')).rejects.toMatchObject({ status: 502, code: 'HTTP_502' });
});

it('accepts an answer without a body', async () => {
  answer(204, null);
  await expect(api('/session/activity', { body: {} })).resolves.toBeUndefined();
});
