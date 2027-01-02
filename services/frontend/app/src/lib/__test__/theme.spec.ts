// @vitest-environment jsdom
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { chooseTheme, currentTheme, toggleTheme, watchTheme } from '../theme';

const system = Object.assign(new EventTarget(), { matches: false });

function setSystem(dark: boolean) {
  system.matches = dark;
  system.dispatchEvent(new Event('change'));
}

beforeAll(() => {
  vi.stubGlobal('matchMedia', () => system);
  watchTheme();
});
beforeEach(() => {
  localStorage.clear();
  setSystem(false);
});
afterAll(() => vi.unstubAllGlobals());

it('follows the system until the person chooses', () => {
  setSystem(true);
  expect(currentTheme()).toBe('dark');
});

it('keeps the choice when the system changes', () => {
  setSystem(true);
  toggleTheme();
  expect(currentTheme()).toBe('light');
  setSystem(false);
  setSystem(true);
  expect(currentTheme()).toBe('light');
});

it('follows the system again after switching back to its theme', () => {
  toggleTheme();
  toggleTheme();
  setSystem(true);
  expect(currentTheme()).toBe('dark');
});

it('ignores a stored value it does not know', () => {
  localStorage.setItem('theme', 'purple');
  setSystem(true);
  expect(currentTheme()).toBe('dark');
});

it('keeps a chosen theme that is the one of the system, until Match Device', () => {
  setSystem(true);
  chooseTheme('dark');
  setSystem(false);
  expect(currentTheme()).toBe('dark');
  chooseTheme('device');
  expect(currentTheme()).toBe('light');
});
