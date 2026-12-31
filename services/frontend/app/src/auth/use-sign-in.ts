import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { ApiError } from '@/lib/api';
import { meQuery, signIn } from './auth-api';
import { forget, remember } from './tab-memory';

/** Opens the app, or the screen the person came from, after they signed in. */
export function useEnterApp(redirect: string | undefined): () => void {
  const queryClient = useQueryClient();
  const router = useRouter();
  return () => {
    // It can hold the answer from before, or another person.
    queryClient.removeQueries(meQuery);
    router.history.push(redirect ?? '/');
  };
}

/** Sends a locked account to its own screen. Returns whether it did. */
export function useShowLocked(): (error: Error) => boolean {
  const navigate = useNavigate();
  return (error) => {
    if (!(error instanceof ApiError) || error.code !== 'AUTH_ACCOUNT_LOCKED') return false;
    remember('lockedUntil', Date.now() + Number(error.params.retryAfterSeconds) * 1000);
    void navigate({ to: '/account-locked' });
    return true;
  };
}

export function useSignIn(redirect: string | undefined) {
  const navigate = useNavigate();
  const enterApp = useEnterApp(redirect);
  const showLocked = useShowLocked();
  return useMutation({
    mutationFn: signIn,
    onSuccess: ({ twoFactorRedirect }, { rememberMe }) => {
      forget('account');
      remember('idleTimeout', !rememberMe);
      if (twoFactorRedirect) void navigate({ to: '/two-step', search: { redirect } });
      else enterApp();
    },
    onError: (error) => void showLocked(error),
  });
}
