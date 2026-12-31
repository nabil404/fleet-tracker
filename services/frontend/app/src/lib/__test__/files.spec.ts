import { expect, it } from 'vitest';
import { fileProblem } from '../files';

const file = (type: string, bytes = 1) => new File([new Uint8Array(bytes)], 'x', { type });

it.each([
  ['image/jpeg', 'photo', undefined],
  ['image/webp', 'paper', undefined],
  ['application/pdf', 'paper', undefined],
  ['application/pdf', 'photo', 'Choose a JPEG, PNG or WebP image'],
  ['image/heic', 'paper', 'Choose a PDF, or a JPEG, PNG or WebP image'],
] as const)('checks %s as a %s', (type, use, problem) => {
  expect(fileProblem(file(type), use)).toBe(problem);
});

it('takes a file of 10 MB, and not one byte more', () => {
  const limit = 10 * 1024 * 1024;
  expect(fileProblem(file('image/png', limit), 'photo')).toBeUndefined();
  expect(fileProblem(file('image/png', limit + 1), 'photo')).toBe('Choose a file smaller than 10 MB');
});
