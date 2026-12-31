import { expect, it } from 'vitest';
import { ignitionText, speedText } from '../vehicle-text';

it('shows a missing ignition value as not available, never off', () => {
  expect(ignitionText(null)).toBe('Ignition: Not available');
  expect(ignitionText(false)).toBe('Ignition: Off');
  expect(ignitionText(true)).toBe('Ignition: On');
});

it('rounds speed to whole km/h', () => {
  expect(speedText(18.52)).toBe('19 km/h');
});
