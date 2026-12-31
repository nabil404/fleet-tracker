import { expect, it } from 'vitest';
import { formatAgo, formatDate } from '../format';

const now = new Date('2026-12-31T12:00:00Z');
const before = (seconds: number) => new Date(now.getTime() - seconds * 1000);

it.each([
  [0, 'Just now'],
  [59, 'Just now'],
  [60, '1 min ago'],
  [59 * 60, '59 min ago'],
  [60 * 60, '1 hour ago'],
  [23 * 3600, '23 hours ago'],
  [24 * 3600, '1 day ago'],
  [9 * 24 * 3600, '9 days ago'],
])('says how long ago %i seconds are', (seconds, text) => {
  expect(formatAgo(before(seconds), now)).toBe(text);
});

it('says Just now when the server clock is ahead of this one', () => {
  expect(formatAgo(before(-90), now)).toBe('Just now');
});

it('gives the date after 30 days', () => {
  expect(formatAgo(new Date('2026-11-12T12:00:00Z'), now)).toBe('Nov 12');
});

it('shows the year only when it is not this year', () => {
  expect(formatDate(new Date('2026-03-05T12:00:00Z'), now)).toBe('Mar 5');
  expect(formatDate(new Date('2025-03-05T12:00:00Z'), now)).toBe('Mar 5, 2025');
});
