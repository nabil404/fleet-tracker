import { expect, it } from 'vitest';
import { headingOf } from '../vehicle-marker';

it('shows the direction of a moving vehicle, north included', () => {
  expect(headingOf({ speedKmh: 40, course: 270 })).toBe(270);
  expect(headingOf({ speedKmh: 40, course: 0 })).toBe(0);
});

it('shows no direction when the device sent none', () => {
  expect(headingOf({ speedKmh: 40, course: null })).toBeNull();
});

it('shows no direction for a vehicle whose speed reads 0 km/h', () => {
  expect(headingOf({ speedKmh: 0.4, course: 90 })).toBeNull();
});
