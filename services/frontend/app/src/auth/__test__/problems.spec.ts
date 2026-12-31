import { expect, it } from 'vitest';
import type { ErrorResponse } from '@tracker/types/errors';
import { ApiError } from '@/lib/api';
import { requestProblem } from '../problems';

const failed = (status: number, error?: Partial<ErrorResponse['error']>) =>
  requestProblem(
    new ApiError(status, error && { code: 'HTTP_400', message: '', params: {}, ...error }),
  );

it('says how many tries are left', () => {
  const left = (triesLeft: number) =>
    failed(401, { code: 'AUTH_INVALID_CREDENTIALS', params: { triesLeft } })?.text;
  expect(left(3)).toBe('3 tries left before this account locks');
  expect(left(1)).toBe('1 try left before this account locks');
});

it('tells a used password from a weak one', () => {
  const newPassword = (code: 'PASSWORD_REUSED' | 'MISSING_NUMBER') =>
    failed(400, {
      code: 'VALIDATION_FAILED',
      fields: { newPassword: [{ code, message: '', params: {} }] },
    })?.title;
  expect(newPassword('PASSWORD_REUSED')).toBe('Password Used Before');
  expect(newPassword('MISSING_NUMBER')).toBe('Password Too Weak');
});

it('explains a rate limit, which has no error code of ours', () => {
  expect(failed(429)?.title).toBe('Too Many Tries');
});

it('tells a missing connection from a failing server', () => {
  expect(requestProblem(new TypeError('Failed to fetch'))?.title).toBe('No Connection');
  expect(failed(502)?.title).toBe('Something Went Wrong');
  expect(requestProblem(null)).toBeUndefined();
});
