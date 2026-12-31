import { createFileRoute, redirect } from '@tanstack/react-router';
import { CheckEmailPage, guestsOnly, recall } from '@/features/auth';

export const Route = createFileRoute('/(auth)/check-email')({
  beforeLoad: guestsOnly,
  loader: () => {
    const email = recall('resetEmail');
    if (!email) throw redirect({ to: '/forgot-password' });
    return { email };
  },
  component: CheckEmailPage,
});
