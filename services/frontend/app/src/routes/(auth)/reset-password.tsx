import { createFileRoute } from '@tanstack/react-router';
import { guestsOnly, ResetPasswordPage } from '@/features/auth';

export const Route = createFileRoute('/(auth)/reset-password')({
  // Better Auth adds ?token=, or ?error= when the link is wrong or out of date.
  validateSearch: (search): { token?: string } => ({
    token: typeof search.token === 'string' && !search.error ? search.token : undefined,
  }),
  beforeLoad: async ({ search, abortController }) => {
    // A link from an email can be for another account than the one signed in here.
    if (!search.token) await guestsOnly({ search: {}, abortController });
  },
  component: ResetPasswordPage,
});
