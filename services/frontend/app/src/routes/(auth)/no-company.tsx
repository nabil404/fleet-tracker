import { createFileRoute, redirect } from '@tanstack/react-router';
import { meQuery, NoCompanyPage } from '@/features/auth';
import { ApiError } from '@/lib/api-error';

export const Route = createFileRoute('/(auth)/no-company')({
  loader: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(meQuery);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'NO_ACTIVE_COMPANY') return;
      if (error.status === 401) throw redirect({ to: '/sign-in' });
      throw error;
    }
    throw redirect({ to: '/' });
  },
  component: NoCompanyPage,
});
