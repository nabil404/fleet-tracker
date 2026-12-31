import { createFileRoute, redirect } from '@tanstack/react-router';
import { meQuery, recall, remember } from '@/features/auth';
import { AppLayout } from '@/features/layout';
import { ApiError } from '@/lib/api-error';

/** Everything for a signed-in person. It has no address of its own, only its tabs do. */
export const Route = createFileRoute('/_app')({
  loader: async ({ context, location }) => {
    try {
      const me = await context.queryClient.ensureQueryData(meQuery);
      remember('account', { name: me.user.name, email: me.user.email });
      return me;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'NO_ACTIVE_COMPANY') throw redirect({ to: '/no-company' });
      if (error.status !== 401) throw error;
      const timedOut = recall('account') && recall('idleTimeout');
      throw redirect({
        to: timedOut ? '/session-timed-out' : '/sign-in',
        // The dashboard is where people go anyway.
        search: location.href === '/' ? {} : { redirect: location.href },
      });
    }
  },
  component: AppLayout,
});
