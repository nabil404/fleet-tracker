import type { FleetVehicle, Paper } from '@tracker/types/vehicles';
import { expect, it } from 'vitest';
import { paper, vehicle } from '@/__test__/fake-fleet';
import '@/i18n';
import { attentionOf } from '../attention';

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
const textOf = (values: Partial<FleetVehicle>) => attentionOf(vehicle(1, values))?.text;
const expired: Paper[] = [paper('fitness', { status: 'expired' })];
const expiring: Paper[] = [
  paper('registration', { status: 'missing' }),
  paper('insurance', { status: 'expiring' }),
];
const position = (minutesAgo: number) => ({
  at: at(minutesAgo),
  latitude: 23,
  longitude: 90,
  speedKmh: 0,
});
const tracker = { id: 't', numberEnd: '0418', lastSignalAt: at(1) };

it('says nothing about a vehicle in order', () => {
  expect(attentionOf(vehicle(1))).toBeUndefined();
});

it('names the most urgent thing first', () => {
  const late = { odometerKm: 100, nextServiceKm: 50, tracker: null };
  expect(attentionOf(vehicle(1, { ...late, papers: expired, status: 'offline' }))).toEqual({
    text: 'Location Old',
    tone: 'danger',
  });
  expect(attentionOf(vehicle(1, { ...late, papers: [...expiring, ...expired] }))).toEqual({
    text: 'Fitness Expired',
    tone: 'danger',
  });
  expect(attentionOf(vehicle(1, { ...late, papers: expiring }))).toEqual({
    text: 'Insurance Expiring',
    tone: 'warning',
  });
  expect(attentionOf(vehicle(1, late))).toEqual({ text: 'Service Due', tone: 'accent' });
});

it.each([
  [500, 'Service Due'],
  [501, undefined],
])('compares the next service with the odometer: %i km left', (left, text) => {
  expect(textOf({ odometerKm: 1000, nextServiceKm: 1000 + left })).toBe(text);
});

it('does not ask for service without an odometer, or in the workshop', () => {
  expect(textOf({ odometerKm: null, nextServiceKm: 10 })).toBeUndefined();
  expect(textOf({ odometerKm: 9, nextServiceKm: 10, status: 'inMaintenance' })).toBeUndefined();
});

it('tells a tracker without a GPS fix from one that stands still', () => {
  expect(textOf({ tracker, lastPosition: position(17) })).toBe('Location Old');
  expect(textOf({ tracker, lastPosition: position(15) })).toBeUndefined();
});

it('tells no tracker from no signal', () => {
  expect(textOf({ tracker: null, lastPosition: null })).toBe('No Tracker');
  expect(textOf({ tracker: { ...tracker, lastSignalAt: null }, lastPosition: null })).toBe(
    'No Signal Yet',
  );
});
