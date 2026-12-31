import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { refreshFleet } from '@/lib/fleet-cache';
import { showProblem } from '@/lib/fleet-problems';
import { showDone, showRemoved } from '@/lib/toast';

/** A change that answers with the record as it is now. `keyOf` is the key of its own query. */
export function useFleetChange<T, R>(
  change: (values: T) => Promise<R>,
  keyOf?: (record: R) => QueryKey,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (record) => {
      if (keyOf) queryClient.setQueryData(keyOf(record), record);
    },
    // Also after a refusal, because then someone else changed something.
    onSettled: () => refreshFleet(queryClient),
  });
}

/**
 * Removes the record at `path`. Its message offers to undo, and works without the page that
 * removed the record, which is closed by then.
 */
export function useRemoval<R>(
  path: string,
  { removed, restored }: { removed: string; restored: (record: R) => string },
) {
  const queryClient = useQueryClient();
  const restore = async () => {
    try {
      showDone(restored(await api<R>(`${path}/restore`, { method: 'POST' })));
    } catch (error) {
      showProblem(error as Error);
    }
    refreshFleet(queryClient);
  };
  return useMutation({
    mutationFn: () => api(path, { method: 'DELETE' }),
    onSuccess: () => void showRemoved(removed, () => void restore()),
    onSettled: () => refreshFleet(queryClient),
  });
}
