import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { InvitedRole } from '@tracker/types/company';
import type { User, UserList } from '@tracker/types/users';
import { useFleetChange, useRemoval, useUndoable } from '@/hooks/use-fleet-change';
import i18n from '@/i18n';
import { api } from '@/lib/api';
import { choicesOf, choicesQuery } from '@/lib/choices';
import { LIST_SIZE, MORE_SIZE, retry, USERS } from '@/lib/fleet-cache';
import { isInvited } from './lib/rights';
import type { Show } from './lib/search';
import type { UserBody } from './lib/user-form';

const pathOf = (id: string) => `/users/${id}`;

export const userListQuery = ({
  q,
  show,
  role,
  depotIds,
  page,
}: {
  q: string;
  show: Show;
  role: InvitedRole | undefined;
  depotIds: string[] | undefined;
  page: number;
}) =>
  queryOptions({
    queryKey: [USERS, 'list', { q, show, role, depotIds, page }],
    queryFn: ({ signal }) =>
      api<UserList>('/users', {
        query: {
          q: q || undefined,
          show: show === 'all' ? undefined : show,
          role,
          depotId: depotIds,
          page,
          limit: LIST_SIZE,
        },
        signal,
      }),
    placeholderData: keepPreviousData,
    retry,
  });

export const userQuery = (id: string) =>
  queryOptions({
    queryKey: [USERS, 'one', id],
    queryFn: ({ signal }) => api<User>(pathOf(id), { signal }),
    retry,
  });

/** The admins who can become the owner. The list also has the owner, who cannot be picked. */
export const newOwnersQuery = (q: string) =>
  choicesQuery([USERS, 'newOwners', q], async (signal) => {
    const query = { q: q || undefined, role: 'admin', show: 'active', limit: MORE_SIZE };
    const page = await api<UserList>('/users', { query, signal });
    const { choices, more } = choicesOf(page, ({ id, name, email, role }) => ({
      id,
      label: name,
      note: email,
      disabled: role === 'owner',
    }));
    return { choices: choices.filter(({ disabled }) => !disabled), more };
  });

const useUserChange = <T>(change: (values: T) => Promise<User>) =>
  useFleetChange(change, ({ id }) => userQuery(id).queryKey);

export const useInviteUser = () =>
  useUserChange((body: UserBody & { email: string }) => api<User>('/users', { body }));

export const useUpdateUser = (id: string) =>
  useUserChange((body: Partial<UserBody>) => api<User>(pathOf(id), { method: 'PATCH', body }));

export const useResendInvitation = (id: string) =>
  useUserChange(() => api<User>(`${pathOf(id)}/resend-invitation`, { method: 'POST' }));

export const useSendPasswordReset = (id: string) =>
  useFleetChange(() => api(`${pathOf(id)}/send-password-reset`, { method: 'POST' }));

const restoreAccess = (id: string) =>
  api<User>(`${pathOf(id)}/restore-access`, { method: 'POST' });

export const useRestoreAccess = (id: string) => useUserChange(() => restoreAccess(id));

export const useSuspendUser = ({ id, name }: User) =>
  useUndoable<User>(
    () => api<User>(`${pathOf(id)}/suspend`, { method: 'POST' }),
    () => restoreAccess(id),
    {
      done: i18n.t('users:done.suspended', { name }),
      undone: () => i18n.t('users:done.canSignIn', { name }),
    },
  );

/** Removes a member, or cancels an invitation. */
export function useRemoveUser(user: User) {
  const { id, name } = user;
  const invited = isInvited(user);
  return useRemoval<User>(pathOf(id), {
    removed: i18n.t(invited ? 'users:done.canceled' : 'users:done.removed', { name }),
    restored: () => i18n.t(invited ? 'users:done.inviteRestored' : 'users:done.restored', { name }),
  });
}

export const useMakeOwner = () =>
  useUserChange(({ id, password }: { id: string; password: string }) =>
    api<User>(`${pathOf(id)}/make-owner`, { body: { password } }),
  );
