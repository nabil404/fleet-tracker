import type { Driver } from '@tracker/types/drivers';
import type { FleetVehicle } from '@tracker/types/vehicles';
import { expect, it } from 'vitest';
import { dayVehicleChoice, driverChoice } from '../choices';

const driver = (values: Partial<Driver> = {}) =>
  ({
    id: 'd1',
    name: 'Karim Uddin',
    photoUrl: null,
    duty: 'free',
    assignment: null,
    license: { status: 'valid' },
    ...values,
  }) as Driver;
const on = (id: string) =>
  ({ duty: 'onDuty', assignment: { vehicle: { id, name: 'TRK-1042' }, shift: 'day' } }) as const;

it('offers a free driver', () => {
  expect(driverChoice(driver(), 'v1')).toEqual({ id: 'd1', label: 'Karim Uddin', photoUrl: null });
});

it.each([
  ['on another vehicle', on('v2'), 'on TRK-1042'],
  ['on leave', { duty: 'onLeave' }, 'On Leave'],
  ['absent', { duty: 'absent' }, 'Absent'],
] as const)('does not offer a driver who is %s, and says why', (_, values, note) => {
  expect(driverChoice(driver(values), 'v1')).toMatchObject({ disabled: true, note });
});

it('offers the drivers of the vehicle itself, so that they can swap shifts', () => {
  expect(driverChoice(driver(on('v1')), 'v1').disabled).toBeUndefined();
  expect(driverChoice(driver(on('v1')), undefined).disabled).toBe(true);
});

it('warns about an expired license, but still offers the driver', () => {
  const choice = driverChoice(
    driver({ license: { type: 'heavy', number: '1', expiresOn: '2020-01-01', status: 'expired' } }),
    'v1',
  );
  expect(choice).toMatchObject({ note: 'License Expired' });
  expect(choice.disabled).toBeUndefined();
});

const vehicle = (values: Partial<FleetVehicle> = {}) =>
  ({ id: 'v1', name: 'TRK-1042', maintenance: null, dayDriver: null, ...values }) as FleetVehicle;
const dayDriver = { id: 'd2', name: 'Salam Mia', photoUrl: null, phoneNumber: '555-0102' };

it('offers a vehicle without a day driver', () => {
  expect(dayVehicleChoice(vehicle(), 'd1')).toEqual({ id: 'v1', label: 'TRK-1042' });
  expect(dayVehicleChoice(vehicle({ dayDriver }), 'd2').disabled).toBeUndefined();
});

it.each([
  ['has a day driver', { dayDriver }, 'Salam Mia'],
  [
    'is in maintenance',
    { maintenance: { reason: 'Brakes', expectedBackOn: '2026-01-01', since: '' } },
    'In Maintenance',
  ],
])('does not offer a vehicle that %s, and says why', (_, values, note) => {
  expect(dayVehicleChoice(vehicle(values), 'd1')).toMatchObject({ disabled: true, note });
});
