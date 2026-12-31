import { useEffect } from 'react';
import { ApiError } from '@/lib/api-error';
import { reportActivity } from '../queries';

const EVERY_MS = 60_000;
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/**
 * Keeps the session open while the person uses the page, with at most one request a
 * minute. A map that only updates itself does not count.
 */
export function useActivity(onSignedOut: () => void): void {
  useEffect(() => {
    let last = 0;
    const report = () => {
      if (Date.now() - last < EVERY_MS) return;
      last = Date.now();
      reportActivity().catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) onSignedOut();
      });
    };
    const page = new AbortController();
    for (const event of EVENTS) {
      window.addEventListener(event, report, { passive: true, signal: page.signal });
    }
    return () => page.abort();
  }, [onSignedOut]);
}
