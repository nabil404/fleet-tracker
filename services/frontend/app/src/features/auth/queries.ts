import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import type { InvitationPreview, Me } from '@tracker/types/company';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-error';
import { forget, recall, remember } from './lib/tab-memory';

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: ({ signal }) => api<Me>('/me', { signal }),
  retry: false,
  staleTime: Infinity,
});

/** Asks again who is signed in, after a change to their own name or role. */
export function useRefreshMe(): () => Promise<void> {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    await router.invalidate();
  };
}

/** Who is signed in, or null. Unlike /me, it also answers for a person in no company. */
export const getSession = (signal?: AbortSignal) =>
  api<{ user: Pick<Me['user'], 'id' | 'name' | 'email'> } | null>('/auth/get-session', { signal });

const invitationPath = (token: string) => `/invitations/${encodeURIComponent(token)}`;

export const getInvitation = (token: string, signal?: AbortSignal) =>
  api<InvitationPreview>(invitationPath(token), { signal });

export const reportActivity = () => api('/session/activity', { body: {} });

const requestResetLink = (email: string) =>
  api<unknown>('/auth/request-password-reset', { body: { email, redirectTo: '/reset-password' } });

/** Opens the app, or the screen the person came from, after they signed in. */
function useEnterApp(redirect: string | undefined): () => void {
  const queryClient = useQueryClient();
  const router = useRouter();
  return () => {
    // It can hold the answer from before, or another person.
    queryClient.removeQueries(meQuery);
    router.history.push(redirect ?? '/');
  };
}

/** Sends a locked account to its own screen. Returns whether it did. */
function useShowLocked(): (error: Error) => boolean {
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
    mutationFn: (body: { email: string; password: string; rememberMe: boolean }) =>
      api<{ twoFactorRedirect?: boolean }>('/auth/sign-in/email', { body }),
    onSuccess: ({ twoFactorRedirect }, { rememberMe }) => {
      forget('account');
      remember('idleTimeout', !rememberMe);
      if (twoFactorRedirect) void navigate({ to: '/two-step', search: { redirect } });
      else enterApp();
    },
    onError: (error) => void showLocked(error),
  });
}

/** Checks a code from the authenticator app, or a recovery code. */
export function useVerifyCode(redirect: string | undefined, onRefused: () => void) {
  const enterApp = useEnterApp(redirect);
  const showLocked = useShowLocked();
  return useMutation({
    mutationFn: ({ recovery, ...body }: { recovery: boolean; code: string; trustDevice: boolean }) =>
      api<unknown>(`/auth/two-factor/verify-${recovery ? 'backup-code' : 'totp'}`, { body }),
    onSuccess: enterApp,
    onError: (error) => {
      if (!showLocked(error)) onRefused();
    },
  });
}

/** Signs out, then opens the sign-in page, which can lead on to `redirect`. */
export function useSignOut(redirect?: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api<unknown>('/auth/sign-out', { body: {} }),
    onSuccess: async () => {
      forget('account', 'idleTimeout');
      // The session is over, so a form with unsaved changes must not keep the person here.
      await navigate({ to: '/sign-in', search: { redirect }, ignoreBlocker: true });
      queryClient.clear();
    },
  });
}

/** Sends a reset link, then opens Check Your Email. */
export function useRequestResetLink() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: requestResetLink,
    onSuccess: (_, email) => {
      remember('resetEmail', email);
      void navigate({ to: '/check-email' });
    },
  });
}

/** Sends a reset link again, from Check Your Email. */
export const useResendResetLink = () => useMutation({ mutationFn: requestResetLink });

/** Replaces an expired reset link, or asks for the email when this tab does not know it. */
export function useReplaceResetLink() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async () => {
      // Known only when this tab asked for the link.
      const email = recall('resetEmail');
      if (email) await requestResetLink(email);
      return email;
    },
    onSuccess: (email) => void navigate({ to: email ? '/check-email' : '/forgot-password' }),
  });
}

export function useResetPassword() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (body: { token: string; newPassword: string }) =>
      api<unknown>('/auth/reset-password', { body }),
    // The used link must not stay behind the Back button.
    onSuccess: () => void navigate({ to: '/password-updated', replace: true }),
  });
}

/** Accepts an invitation, as a new person or with the account that is signed in. */
export function useAcceptInvitation(token: string) {
  const navigate = useNavigate();
  const enterApp = useEnterApp(undefined);
  return useMutation({
    mutationFn: (person?: { name: string; password: string; acceptTerms: boolean }) =>
      api(`${invitationPath(token)}/accept`, { body: person ?? {} }),
    onSuccess: (_, person) => {
      if (person) {
        forget('account');
        // Joining signs in with a kept session.
        remember('idleTimeout', false);
      }
      enterApp();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'INVITATION_SIGN_IN_REQUIRED') {
        void navigate({ to: '/sign-in', search: { redirect: `/invite/${token}` } });
      }
    },
  });
}
