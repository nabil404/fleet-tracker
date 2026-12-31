import { queryOptions } from '@tanstack/react-query';
import type { InvitationPreview, Me } from '@tracker/types/company';
import { api } from '@/lib/api';

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: ({ signal }) => api<Me>('/me', { signal }),
  retry: false,
  staleTime: Infinity,
});

/** Who is signed in, or null. Unlike /me, it also answers for a person in no company. */
export const getSession = (signal?: AbortSignal) =>
  api<{ user: Me['user'] } | null>('/auth/get-session', { signal });

export const signIn = (body: { email: string; password: string; rememberMe: boolean }) =>
  api<{ twoFactorRedirect?: boolean }>('/auth/sign-in/email', { body });

export const signOut = () => api<unknown>('/auth/sign-out', { body: {} });

export const verifyCode = (code: string, trustDevice: boolean) =>
  api<unknown>('/auth/two-factor/verify-totp', { body: { code, trustDevice } });

export const verifyRecoveryCode = (code: string, trustDevice: boolean) =>
  api<unknown>('/auth/two-factor/verify-backup-code', { body: { code, trustDevice } });

export const requestResetLink = (email: string) =>
  api<unknown>('/auth/request-password-reset', { body: { email, redirectTo: '/reset-password' } });

export const resetPassword = (token: string, newPassword: string) =>
  api<unknown>('/auth/reset-password', { body: { token, newPassword } });

export const getInvitation = (token: string, signal?: AbortSignal) =>
  api<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`, { signal });

export const acceptInvitation = (
  token: string,
  person?: { name: string; password: string; acceptTerms: boolean },
) => api(`/invitations/${encodeURIComponent(token)}/accept`, { body: person ?? {} });

export const reportActivity = () => api('/session/activity', { body: {} });
