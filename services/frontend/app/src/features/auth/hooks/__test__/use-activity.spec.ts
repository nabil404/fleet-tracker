// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useActivity } from '../use-activity';

const fetched = vi.fn();
const onSignedOut = vi.fn();
const move = () => window.dispatchEvent(new Event('pointermove'));

beforeEach(() => {
  vi.useFakeTimers();
  fetched.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  onSignedOut.mockReset();
  vi.stubGlobal('fetch', fetched);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('reports activity at most once a minute', () => {
  renderHook(() => useActivity(onSignedOut));
  move();
  move();
  vi.advanceTimersByTime(59_999);
  move();
  expect(fetched).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  move();
  expect(fetched).toHaveBeenCalledTimes(2);
});

it('sends nothing while the person does nothing', () => {
  renderHook(() => useActivity(onSignedOut));
  vi.advanceTimersByTime(3_600_000);
  expect(fetched).not.toHaveBeenCalled();
});

it('says when the session has ended, but not when the API is away', async () => {
  renderHook(() => useActivity(onSignedOut));
  fetched.mockImplementation(async () => new Response(null, { status: 502 }));
  move();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(onSignedOut).not.toHaveBeenCalled();
  fetched.mockImplementation(async () => new Response(null, { status: 401 }));
  move();
  await vi.advanceTimersByTimeAsync(0);
  expect(onSignedOut).toHaveBeenCalledOnce();
});
