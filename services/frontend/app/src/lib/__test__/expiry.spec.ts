import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { expiryText, licenseText, paperText } from '../expiry';

beforeEach(() => {
  vi.useFakeTimers();
  // Late in the evening, when a careless count is a day off.
  vi.setSystemTime(new Date(2026, 5, 15, 23, 30));
});
afterEach(() => void vi.useRealTimers());

it.each([
  ['2026-06-12', 'Expired 3 days ago'],
  ['2026-06-14', 'Expired 1 day ago'],
  ['2026-06-15', 'Expires today'],
  ['2026-06-16', 'Expires in 1 day'],
  ['2026-07-15', 'Expires in 30 days'],
])('counts the days to %s', (date, text) => {
  expect(expiryText(date)).toBe(text);
});

it.each([
  ['2026-06-12', 'expired', 'Expired 3 days ago'],
  ['2026-06-21', 'expiring', 'Expires in 6 days'],
  ['2026-07-20', 'valid', 'Valid for 1 month'],
  ['2027-08-19', 'valid', 'Valid for 14 months'],
  ['2028-06-20', 'valid', 'Valid for 2 years'],
] as const)('says how long a license to %s is valid', (expiresOn, status, text) => {
  expect(licenseText({ expiresOn, status })).toBe(text);
});

it.each([
  [null, 'missing', 'Not added'],
  ['2027-06-12', 'valid', 'In date'],
  ['2026-06-21', 'expiring', 'Expires in 6 days'],
  ['2026-06-12', 'expired', 'Expired 3 days ago'],
] as const)('describes a paper to %s', (expiresOn, status, text) => {
  expect(paperText({ expiresOn, status })).toBe(text);
});
