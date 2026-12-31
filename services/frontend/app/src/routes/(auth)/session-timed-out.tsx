import { createFileRoute, redirect } from '@tanstack/react-router';
import { guestsOnly, recall, SessionTimedOutPage, withRedirect } from '@/features/auth';

export const Route = createFileRoute('/(auth)/session-timed-out')({
  validateSearch: withRedirect,
  beforeLoad: guestsOnly,
  loader: () => {
    const account = recall('account');
    if (!account) throw redirect({ to: '/sign-in' });
    return { account };
  },
  component: SessionTimedOutPage,
});
