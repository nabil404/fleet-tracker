import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { ACCESS, type Area } from '@tracker/types/access';
import { getSession, meQuery } from '../queries';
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

/** Sends a person without this access to the dashboard. It is a loader for a tab or a form. */
export const requireAccess =
  (kind: 'view' | 'edit', area: Area) =>
  async ({ context }: { context: { queryClient: QueryClient } }): Promise<void> => {
    // _app asks the same at the same time, and deals with a person who is not signed in.
    const me = await context.queryClient.ensureQueryData(meQuery).catch(() => null);
    if (me && !ACCESS[area][kind].includes(me.role)) throw redirect({ to: '/' });
  };
