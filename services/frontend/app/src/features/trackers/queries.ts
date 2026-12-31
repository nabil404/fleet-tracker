import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type {
  Tracker,
  TrackerEvent,
  TrackerList,
  TrackerSetup,
  Vehicle,
} from '@tracker/types/trackers';
import type { VehicleDetails } from '@tracker/types/vehicles';
import i18n from '@/i18n';
import { useFleetChange, useRemoval } from '@/hooks/use-fleet-change';
import { api } from '@/lib/api';
import { LIST_SIZE, retry, TRACKERS, VEHICLES } from '@/lib/fleet-cache';
import { historyOf } from '@/lib/history';
import type { Show } from './lib/search';
import { shortNumber } from './lib/tracker-text';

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

/** The vehicle that a tracker is set up for, or null when it has another tracker by now. */
export const vehicleForQuery = (id: string) =>
  queryOptions({
    queryKey: [VEHICLES, 'for-tracker', id],
    queryFn: async ({ signal }): Promise<Vehicle | null> => {
      const { name, tracker } = await api<VehicleDetails>(`/vehicles/${id}`, { signal });
      return tracker ? null : { id, name };
    },
    retry,
  });

export const historyQuery = (id: string) =>
  historyOf<TrackerEvent>([TRACKERS, 'history', id], `${pathOf(id)}/history`);

const useTrackerChange = <T>(change: (values: T) => Promise<Tracker>) =>
  useFleetChange(change, ({ id }) => trackerQuery(id).queryKey);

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

export const useRemoveTracker = ({ id, number, vehicle }: Tracker) =>
  useRemoval<Tracker>(pathOf(id), {
    removed: i18n.t('trackers:done.removed', { number: shortNumber(number) }),
    restored: (tracker) => {
      const names = { number: shortNumber(number), vehicle: vehicle?.name };
      return vehicle && !tracker.vehicle
        ? i18n.t('trackers:done.restoredUnlinked', names)
        : i18n.t('trackers:done.restored', names);
    },
  });
