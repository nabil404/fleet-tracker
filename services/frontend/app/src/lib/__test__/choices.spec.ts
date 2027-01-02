import type { FleetVehicle } from '@tracker/types/vehicles';
import { expect, it } from 'vitest';
import { usualVehicleChoice } from '../choices';

const vehicle = (values: Partial<FleetVehicle> = {}) =>
  ({ id: 'v1', name: 'TRK-1042', usualDriver: null, ...values }) as FleetVehicle;
const usualDriver = { id: 'd2', name: 'Salam Mia', photoUrl: null, phoneNumber: '555-0102' };

it('names the usual driver that a vehicle has, unless it is the same person', () => {
  const choice = { id: 'v1', label: 'TRK-1042' };
  expect(usualVehicleChoice(vehicle(), 'd1')).toEqual(choice);
  expect(usualVehicleChoice(vehicle({ usualDriver }), 'd2')).toEqual(choice);
  expect(usualVehicleChoice(vehicle({ usualDriver }), 'd1')).toEqual({ ...choice, note: 'Salam Mia' });
});
