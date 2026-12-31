import { expect, it } from 'vitest';
import { pageNumbers } from '../page-numbers';

it.each([
  [1, 24, '1 2 3 4 gap 24'],
  [3, 24, '1 2 3 4 gap 24'],
  [12, 24, '1 gap 11 12 13 gap 24'],
  [22, 24, '1 gap 21 22 23 24'],
  [24, 24, '1 gap 21 22 23 24'],
])('lists the ends and the pages around page %i of %i', (current, last, expected) => {
  expect(pageNumbers(current, last).join(' ')).toBe(expected);
});

it.each([
  [1, 1, '1'],
  [2, 5, '1 2 3 4 5'],
  // Pages 2 and 6 would each be alone behind a gap.
  [4, 7, '1 2 3 4 5 6 7'],
])('shows a page instead of a gap that hides only that one: page %i of %i', (current, last, expected) => {
  expect(pageNumbers(current, last).join(' ')).toBe(expected);
});
