import { expect, it } from 'vitest';
import type { PublicVehicle } from '@tracker/types/realtime';
import { applyMessage } from '../vehicle-state';

const vehicle = (vehicleId: string, clock: string): PublicVehicle => ({
  vehicleId,
  vehicleName: `Vehicle ${vehicleId}`,
  fixTime: `2026-12-28T${clock}.000Z`,
  latitude: 23.8103,
  longitude: 90.4125,
  speedKmh: 18.52,
  course: 90,
  ignition: null,
});
const empty = new Map<string, PublicVehicle>();
const with10 = applyMessage(empty, { type: 'snapshot', vehicles: [vehicle('a', '10:00:00')] });

it('adds vehicles from a snapshot', () => {
  expect([...with10.values()]).toEqual([vehicle('a', '10:00:00')]);
});

it('moves a vehicle on a newer position', () => {
  const next = applyMessage(with10, { type: 'position', vehicle: vehicle('a', '10:00:05') });
  expect(next.get('a')?.fixTime).toBe('2026-12-28T10:00:05.000Z');
});

it('adds a vehicle that was not in the snapshot', () => {
  const next = applyMessage(with10, { type: 'position', vehicle: vehicle('b', '09:00:00') });
  expect([...next.keys()]).toEqual(['a', 'b']);
});

it('ignores a position older than the current one', () => {
  const next = applyMessage(with10, { type: 'position', vehicle: vehicle('a', '09:59:59') });
  expect(next.get('a')?.fixTime).toBe('2026-12-28T10:00:00.000Z');
});

it('keeps a newer position when an older snapshot arrives', () => {
  const next = applyMessage(with10, { type: 'snapshot', vehicles: [vehicle('a', '09:00:00')] });
  expect(next.get('a')?.fixTime).toBe('2026-12-28T10:00:00.000Z');
});

it('drops vehicles that a new snapshot no longer has', () => {
  const next = applyMessage(with10, { type: 'snapshot', vehicles: [vehicle('b', '10:00:00')] });
  expect([...next.keys()]).toEqual(['b']);
});
