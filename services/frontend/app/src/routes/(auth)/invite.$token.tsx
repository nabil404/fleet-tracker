import { createFileRoute } from '@tanstack/react-router';
import { getInvitation, getSession, InvitePage } from '@/features/auth';
import { ApiError } from '@/lib/api-error';

export const Route = createFileRoute('/(auth)/invite/$token')({
  loader: async ({ params, abortController: { signal } }) => {
    try {
      const [invite, session] = await Promise.all([
        getInvitation(params.token, signal),
        getSession(signal).catch(() => null),
      ]);
      return { invite, signedInAs: session?.user.email };
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return { invite: null };
      throw error;
    }
  },
  component: InvitePage,
});
