import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
/** `device` follows the system. */
export type ThemeChoice = Theme | 'device';

const KEY = 'theme';

function systemTheme(): Theme {
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function currentChoice(): ThemeChoice {
  const chosen = localStorage.getItem(KEY);
  return chosen === 'light' || chosen === 'dark' ? chosen : 'device';
}

/** Sets the theme the person chose, or the system's if they chose none. */
function apply(): void {
  const chosen = currentChoice();
  document.documentElement.dataset.theme = chosen === 'device' ? systemTheme() : chosen;
}

/** Keeps up with the system, and with a choice made in another tab. */
export function watchTheme(): void {
  apply();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply);
  window.addEventListener('storage', apply);
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Going back to the system's theme forgets the choice, so the page follows the system again. */
export function toggleTheme(): void {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  chooseTheme(next === systemTheme() ? 'device' : next);
}

export function chooseTheme(choice: ThemeChoice): void {
  if (choice === 'device') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  apply();
}

/**
 * Calls the listener after each change. That includes a change of only the choice, because `apply`
 * sets the attribute each time. Returns a function that stops it.
 */
export function onThemeChange(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

export function useTheme(): Theme {
  return useSyncExternalStore(onThemeChange, currentTheme);
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(onThemeChange, currentChoice);
}
