import { redirect } from '@tanstack/react-router';
import { getSession } from '../queries';
import { safeRedirect } from './redirect';

// The router keeps the value from the address for a key that is left out here. So a
// refused value must be replaced with undefined.
export const withRedirect = (search: Record<string, unknown>): { redirect?: string } => ({
  redirect: safeRedirect(search.redirect),
});

/**
 * Sends a signed-in person on to the dashboard, or to where they were going. If the API does
 * not answer, the page opens, and its form explains the problem.
 */
export async function guestsOnly({
  search,
  abortController,
}: {
  search: { redirect?: string };
  abortController: AbortController;
}): Promise<void> {
  const session = await getSession(abortController.signal).catch(() => null);
  if (session) throw redirect({ href: search.redirect ?? '/' });
}
