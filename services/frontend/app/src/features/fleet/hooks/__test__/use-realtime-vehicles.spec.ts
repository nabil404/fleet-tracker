// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RealtimeMessage, PublicVehicle } from '@tracker/types/realtime';
import { useRealtimeVehicles } from '../use-realtime-vehicles';

const vehicle: PublicVehicle = {
  vehicleId: 'a',
  vehicleName: 'Vehicle a',
  fixTime: '2026-12-28T10:00:00.000Z',
  latitude: 23.8103,
  longitude: 90.4125,
  speedKmh: 18.52,
  course: 90,
  ignition: null,
};

class FakeSocket extends EventTarget {
  static all: FakeSocket[] = [];
  closed = false;
  constructor() {
    super();
    FakeSocket.all.push(this);
  }
  close() {
    this.closed = true;
  }
  receive(message: RealtimeMessage) {
    act(() => void this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) })));
  }
  drop(code = 1006) {
    act(() => void this.dispatchEvent(new CloseEvent('close', { code })));
  }
}
const newest = () => FakeSocket.all.at(-1)!;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
let onRefused: ReturnType<typeof vi.fn<() => Promise<void>>>;
const start = () => renderHook(() => useRealtimeVehicles('ws://localhost/realtime', onRefused));

beforeEach(() => {
  FakeSocket.all = [];
  onRefused = vi.fn(async () => {});
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('is live once the first snapshot arrives', () => {
  const { result } = start();
  expect(result.current).toEqual({ vehicles: [], status: 'connecting' });
  newest().receive({ type: 'snapshot', vehicles: [vehicle] });
  expect(result.current).toEqual({ vehicles: [vehicle], status: 'live' });
});

it('reconnects after the connection drops, and keeps showing vehicles', () => {
  const { result } = start();
  newest().receive({ type: 'snapshot', vehicles: [vehicle] });
  newest().drop();
  expect(result.current).toEqual({ vehicles: [vehicle], status: 'reconnecting' });

  wait(999);
  expect(FakeSocket.all).toHaveLength(1);
  wait(1);
  expect(FakeSocket.all).toHaveLength(2);
  newest().receive({ type: 'snapshot', vehicles: [vehicle] });
  expect(result.current.status).toBe('live');
});

it('waits longer after each failure, up to 30 seconds', () => {
  start();
  for (const seconds of [1, 2, 4, 8, 16, 30, 30]) {
    const before = FakeSocket.all.length;
    newest().drop();
    wait(seconds * 1000 - 1);
    expect(FakeSocket.all).toHaveLength(before);
    wait(1);
    expect(FakeSocket.all).toHaveLength(before + 1);
  }
});

it('starts again from 1 second after a good connection', () => {
  start();
  newest().drop();
  wait(1000);
  newest().drop();
  wait(2000);
  newest().receive({ type: 'snapshot', vehicles: [] });
  newest().drop();
  wait(1000);
  expect(FakeSocket.all).toHaveLength(4);
});

it.each([4401, 4403])('checks who is signed in after %i, and then connects again', async (code) => {
  let answer = () => {};
  onRefused.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { result } = start();
  newest().receive({ type: 'snapshot', vehicles: [vehicle] });
  newest().drop(code);
  expect(result.current.status).toBe('refused');
  wait(60_000);
  expect(FakeSocket.all).toHaveLength(1);

  await act(async () => answer());
  wait(1000);
  expect(FakeSocket.all).toHaveLength(2);
  newest().receive({ type: 'snapshot', vehicles: [vehicle] });
  expect(result.current.status).toBe('live');
  expect(onRefused).toHaveBeenCalledOnce();
});

it('stays closed when the check finds that the person is signed out', async () => {
  const { unmount } = start();
  onRefused.mockImplementation(async () => unmount());
  newest().drop(4401);
  await act(async () => {});
  wait(60_000);
  expect(FakeSocket.all).toHaveLength(1);
});

it('closes the socket and stops reconnecting when the page closes', () => {
  const { unmount } = start();
  const socket = newest();
  unmount();
  expect(socket.closed).toBe(true);
  socket.drop();
  wait(60_000);
  expect(FakeSocket.all).toHaveLength(1);
});
