import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import type { Page } from '@tracker/types/pagination';
import type {
  Tracker,
  TrackerEvent,
  TrackerList,
  TrackerSetup,
  Vehicle,
} from '@tracker/types/trackers';
import i18n from '@/i18n';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-error';
import { showDone, showRemoved } from '@/lib/toast';
import type { Show } from './lib/search';
import { shortNumber, showProblem } from './lib/tracker-text';

/** Rows in one page of the list. */
const LIST_SIZE = 10;
const PAGE_SIZE = 20;
const SPARES = 100;

/** Every query about trackers starts with it, so one change refreshes them all. */
const TRACKERS = 'trackers';
const VEHICLES = 'vehicles';

/** Asking again does not help when the API refused. */
const retry = (failures: number, error: Error) =>
  failures < 2 && !(error instanceof ApiError && error.status < 500);

const pathOf = (id: string) => `/trackers/${id}`;

const filters: Record<Show, { status?: Tracker['status']; linked?: boolean }> = {
  all: {},
  connected: { status: 'connected' },
  waiting: { status: 'waiting' },
  offline: { status: 'offline' },
  faulty: { status: 'faulty' },
  notLinked: { linked: false },
};

export const trackersQuery = ({ q, show, page }: { q: string; show: Show; page: number }) =>
  queryOptions({
    queryKey: [TRACKERS, 'list', { q, show, page }],
    queryFn: ({ signal }) =>
      api<TrackerList>('/trackers', {
        query: { q: q || undefined, ...filters[show], page, limit: LIST_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData,
    // Connected turns into Offline by itself.
    refetchInterval: 30_000,
    retry,
  });

export const trackerQuery = (id: string) =>
  queryOptions({
    queryKey: [TRACKERS, 'one', id],
    queryFn: ({ signal }) => api<Tracker>(pathOf(id), { signal }),
    refetchInterval: 30_000,
    retry,
  });

export const setupQuery = (id: string) =>
  queryOptions({
    queryKey: [TRACKERS, 'setup', id],
    queryFn: ({ signal }) => api<TrackerSetup>(`${pathOf(id)}/setup`, { signal }),
    // Never show the code of an old number while the new one loads.
    gcTime: 0,
    retry,
  });

export const historyQuery = (id: string) =>
  infiniteQueryOptions({
    queryKey: [TRACKERS, 'history', id],
    queryFn: ({ pageParam, signal }) =>
      api<Page<TrackerEvent>>(`${pathOf(id)}/history`, {
        query: { page: pageParam, limit: PAGE_SIZE },
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: ({ pagination: { page, limit, total } }) =>
      page * limit < total ? page + 1 : undefined,
    retry,
  });

/** What a SearchPicker offers. `more` says that there are others, which a search can find. */
export type Choice = { id: string; label: string };
export type Choices = { choices: Choice[]; more: boolean };

export const vehicleChoice = ({ id, name }: Vehicle): Choice => ({ id, label: name });

const hasMore = ({ data, pagination }: Page<unknown>) => pagination.total > data.length;

/** Vehicles without a tracker. */
export const freeVehiclesQuery = (q: string) =>
  queryOptions({
    queryKey: [VEHICLES, 'free', q],
    queryFn: async ({ signal }): Promise<Choices> => {
      const query = { q: q || undefined, hasTracker: false, limit: PAGE_SIZE };
      const page = await api<Page<Vehicle>>('/vehicles', { query, signal });
      return { choices: page.data.map(vehicleChoice), more: hasMore(page) };
    },
    placeholderData: keepPreviousData,
    retry,
  });

/** Trackers that can replace another one: on no vehicle, and not faulty. */
export const spareTrackersQuery = (q: string) =>
  queryOptions({
    queryKey: [TRACKERS, 'spare', q],
    queryFn: async ({ signal }): Promise<Choices> => {
      // The API cannot leave out the faulty ones, so ask for many at once.
      const query = { q: q || undefined, linked: false, limit: SPARES };
      const page = await api<TrackerList>('/trackers', { query, signal });
      const spare = page.data.filter(({ status }) => status !== 'faulty');
      return {
        choices: spare.map(({ id, number, status }) => ({
          id,
          label: `${number} (${i18n.t(`trackers:status.${status}`)})`,
        })),
        more: hasMore(page),
      };
    },
    placeholderData: keepPreviousData,
    retry,
  });

/** Linking a tracker also changes which vehicles are free. */
function refresh(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: [TRACKERS] });
  void queryClient.invalidateQueries({ queryKey: [VEHICLES] });
}

/** A change that answers with the tracker as it is now. */
function useTrackerChange<T>(change: (values: T) => Promise<Tracker>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (tracker) => queryClient.setQueryData(trackerQuery(tracker.id).queryKey, tracker),
    // Also after a refusal, because then someone else changed something.
    onSettled: () => refresh(queryClient),
  });
}

export const useCreateTracker = () =>
  useTrackerChange((body: { phoneNumber: string }) => api<Tracker>('/trackers', { body }));

export const useUpdateTracker = (id: string) =>
  useTrackerChange((body: { phoneNumber?: string; faulty?: boolean }) =>
    api<Tracker>(pathOf(id), { method: 'PATCH', body }),
  );

export const useLinkTracker = (id: string) =>
  useTrackerChange((vehicleId: string | null) =>
    api<Tracker>(`${pathOf(id)}/vehicle`, { method: 'PUT', body: { vehicleId } }),
  );

/** Answers with the tracker that took over the vehicle. */
export const useReplaceTracker = (id: string) =>
  useTrackerChange((trackerId: string) =>
    api<Tracker>(`${pathOf(id)}/replace`, { body: { trackerId } }),
  );

export const useRenewNumber = (id: string) =>
  useTrackerChange<void>(() => api<Tracker>(`${pathOf(id)}/renew-number`, { method: 'POST' }));

/** Its message offers to undo. The page that removed the tracker is closed by then. */
export function useRemoveTracker({ id, number, vehicle }: Tracker) {
  const queryClient = useQueryClient();
  const restore = async () => {
    try {
      const tracker = await api<Tracker>(`${pathOf(id)}/restore`, { method: 'POST' });
      const names = { number: shortNumber(number), vehicle: vehicle?.name };
      showDone(
        vehicle && !tracker.vehicle
          ? i18n.t('trackers:done.restoredUnlinked', names)
          : i18n.t('trackers:done.restored', names),
      );
    } catch (error) {
      showProblem(error as Error);
    }
    refresh(queryClient);
  };
  return useMutation({
    mutationFn: () => api(pathOf(id), { method: 'DELETE' }),
    onSuccess: () => {
      showRemoved(
        i18n.t('trackers:done.removed', { number: shortNumber(number) }),
        () => void restore(),
      );
    },
    onSettled: () => refresh(queryClient),
  });
}
