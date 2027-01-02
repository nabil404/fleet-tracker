import { useLayoutEffect, useState, useSyncExternalStore } from 'react';

/** How many page skeletons are on screen. One can replace another, so for a moment it is two. */
let skeletons = 0;
const listeners = new Set<() => void>();

function change(by: 1 | -1): void {
  skeletons += by;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tells the page header that the page is loading, for as long as the caller is on screen. */
export function useSayLoading(): void {
  useLayoutEffect(() => {
    change(1);
    return () => change(-1);
  }, []);
}

export const usePageLoading = (): boolean =>
  useSyncExternalStore(subscribe, () => skeletons > 0);

/**
 * Whether the page still waits for its first answer. It does not go back to true, so a later
 * search never takes away the toolbar that the person types in.
 */
export function useFirstLoad(isPending: boolean): boolean {
  const [waiting, setWaiting] = useState(isPending);
  if (waiting && !isPending) setWaiting(false);
  return waiting && isPending;
}
