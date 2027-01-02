import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Me } from '@tracker/types/company';
import type { Device, DeviceList, Security } from '@tracker/types/me';
import { useFleetChange } from '@/hooks/use-fleet-change';
import { api } from '@/lib/api';
import { fileBody } from '@/lib/files';
import { retry } from '@/lib/fleet-cache';
import type { ProfileBody } from './lib/profile-form';

/** Not below the key of meQuery, which the app removes to ask again who is signed in. */
const SETTINGS = 'settings';
/** As many as the API sends at once. Few people are signed in on more devices. */
const MOST_DEVICES = 100;

export const securityQuery = queryOptions({
  queryKey: [SETTINGS, 'security'],
  queryFn: ({ signal }) => api<Security>('/me/security', { signal }),
  retry,
});

export const devicesQuery = queryOptions({
  queryKey: [SETTINGS, 'devices'],
  queryFn: ({ signal }) =>
    api<DeviceList>('/me/devices', { query: { limit: MOST_DEVICES }, signal }),
  retry,
});

/** Their name is also on the Users page, so these two refresh the lists. */
export const useUpdateProfile = () =>
  useFleetChange((body: Partial<ProfileBody>) => api<Me>('/me', { method: 'PATCH', body }));

export const useSaveMyPhoto = () =>
  useFleetChange((photo: File | 'remove') =>
    photo === 'remove'
      ? api('/me/photo', { method: 'DELETE' })
      : api<unknown>('/me/photo', { method: 'PUT', body: fileBody(photo) }),
  );

/** A change to how the person signs in. It can also sign out their other devices. */
function useSignInChange<T, R>(change: (values: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSettled: () => queryClient.invalidateQueries({ queryKey: [SETTINGS] }),
  });
}

export const useChangePassword = () =>
  useSignInChange((body: { currentPassword: string; newPassword: string }) =>
    api('/me/password', { method: 'PUT', body }),
  );

/** Shown once: the API cannot show them again. */
export type TwoStepSetup = { totpURI: string; backupCodes: string[] };

/** Two-step sign-in stays off until a code from the app proves that the app works. */
export const useStartTwoStep = () =>
  useSignInChange((password: string) =>
    api<TwoStepSetup>('/auth/two-factor/enable', { body: { password, method: 'totp' } }),
  );

export const useTurnOnTwoStep = () =>
  useSignInChange((code: string) => api<unknown>('/auth/two-factor/verify-totp', { body: { code } }));

export const useTurnOffTwoStep = () =>
  useSignInChange((password: string) =>
    api<unknown>('/auth/two-factor/disable', { body: { password } }),
  );

export const useSignOutDevice = () =>
  useSignInChange(({ id }: Device) => api(`/me/devices/${id}`, { method: 'DELETE' }));

export const useSignOutOthers = () =>
  useSignInChange(() => api('/me/devices', { method: 'DELETE' }));
