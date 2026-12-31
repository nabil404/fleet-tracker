import { expect, it } from 'vitest';
import { safeRedirect } from '../redirect';

it.each(['/', '/invite/abc.def', '/vehicles?id=1#top'])('follows %s', (path) => {
  expect(safeRedirect(path)).toBe(path);
});

it.each([
  'https://evil.example',
  '//evil.example',
  '/\\evil.example',
  '/\t/evil.example',
  '/\n\\evil.example',
  'javascript:alert(1)',
  'sign-in',
  '',
  undefined,
  ['/'],
])('ignores %j', (value) => {
  expect(safeRedirect(value)).toBeUndefined();
});
