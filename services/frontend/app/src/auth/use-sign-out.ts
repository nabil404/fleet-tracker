import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { signOut } from './auth-api';
import { forget } from './tab-memory';

/** Signs out, then opens the sign-in page, which can lead on to `redirect`. */
export function useSignOut(redirect?: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      forget('account', 'idleTimeout');
      await navigate({ to: '/sign-in', search: { redirect } });
      queryClient.clear();
    },
  });
}
