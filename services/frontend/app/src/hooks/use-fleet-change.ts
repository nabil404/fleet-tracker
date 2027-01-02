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

type UndoTexts<R> = { done: string; undone: (record: R) => string };

/**
 * A change whose message offers to undo it. That works without the page that made the change,
 * which can be closed by then.
 */
export function useUndoable<R>(
  change: () => Promise<unknown>,
  undo: () => Promise<R>,
  { done, undone }: UndoTexts<R>,
) {
  const queryClient = useQueryClient();
  const restore = async () => {
    try {
      showDone(undone(await undo()));
    } catch (error) {
      showProblem(error as Error);
    }
    refreshFleet(queryClient);
  };
  return useMutation({
    mutationFn: change,
    onSuccess: () => void showRemoved(done, () => void restore()),
    onSettled: () => refreshFleet(queryClient),
  });
}

/** Removes the record at `path`. */
export const useRemoval = <R>(
  path: string,
  { removed, restored }: { removed: string; restored: (record: R) => string },
) =>
  useUndoable<R>(
    () => api(path, { method: 'DELETE' }),
    () => api<R>(`${path}/restore`, { method: 'POST' }),
    { done: removed, undone: restored },
  );
