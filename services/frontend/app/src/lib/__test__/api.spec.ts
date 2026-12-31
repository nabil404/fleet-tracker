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

const sent = () => vi.mocked(fetch).mock.calls[0];

it('puts the query in the address and leaves out what is undefined', async () => {
  answer(200, '{}');
  await api('/trackers', { query: { q: 'a&b ', page: 2, linked: false, status: undefined } });
  expect(sent()[0]).toBe('/api/v1/trackers?q=a%26b+&page=2&linked=false');
});

it('sends no question mark for an empty query', async () => {
  answer(200, '{}');
  await api('/trackers', { query: { q: undefined } });
  expect(sent()[0]).toBe('/api/v1/trackers');
});

it('uses the method it is given, with or without a body', async () => {
  answer(204, null);
  await api('/trackers/1', { method: 'DELETE' });
  expect(sent()[1]).toMatchObject({ method: 'DELETE' });
  expect(sent()[1]).not.toHaveProperty('body');

  answer(200, '{}');
  await api('/trackers/1', { method: 'PATCH', body: { faulty: true } });
  expect(sent()[1]).toMatchObject({ method: 'PATCH', body: '{"faulty":true}' });
});

it('posts a body when it is given no method', async () => {
  answer(200, '{}');
  await api('/trackers', { body: {} });
  expect(sent()[1]).toMatchObject({ method: 'POST', body: '{}' });
});

it('sends FormData as it is, so that the browser sets its type', async () => {
  answer(200, '{}');
  const body = new FormData();
  body.append('file', new Blob(['x']), 'x.png');
  await api('/drivers/1/photo', { method: 'PUT', body });
  expect(sent()[1]).toMatchObject({ method: 'PUT', body });
  expect(sent()[1]).not.toHaveProperty('headers');
});
