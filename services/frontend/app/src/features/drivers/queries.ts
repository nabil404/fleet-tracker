import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { Driver, DriverAway, DriverList, DriverTrip, DriverVehicle } from '@tracker/types/drivers';
import i18n from '@/i18n';
import { useFleetChange, useRemoval } from '@/hooks/use-fleet-change';
import { api } from '@/lib/api';
import { fileBody } from '@/lib/files';
import { DRIVERS, LIST_SIZE, retry } from '@/lib/fleet-cache';
import { historyOf } from '@/lib/history';
import type { DriverBody } from './lib/driver-form';
import type { Show } from './lib/search';

const pathOf = (id: string) => `/drivers/${id}`;

export const driverListQuery = ({
  q,
  show,
  depotIds,
  page,
}: {
  q: string;
  show: Show;
  depotIds: string[] | undefined;
  page: number;
}) =>
  queryOptions({
    queryKey: [DRIVERS, 'list', { q, show, depotIds, page }],
    queryFn: ({ signal }) =>
      api<DriverList>('/drivers', {
        query: {
          q: q || undefined,
          show: show === 'all' ? undefined : show,
          depotId: depotIds,
          page,
          limit: LIST_SIZE,
        },
        signal,
      }),
    placeholderData: keepPreviousData,
    retry,
  });

export const driverQuery = (id: string) =>
  queryOptions({
    queryKey: [DRIVERS, 'one', id],
    queryFn: ({ signal }) => api<Driver>(pathOf(id), { signal }),
    retry,
  });

export const driverTripsQuery = (id: string) =>
  historyOf<DriverTrip>([DRIVERS, 'trips', id], `${pathOf(id)}/trips`);

export const driverVehiclesQuery = (id: string) =>
  historyOf<DriverVehicle>([DRIVERS, 'vehicles', id], `${pathOf(id)}/vehicles`);

const useDriverChange = <T>(change: (values: T) => Promise<Driver>) =>
  useFleetChange(change, ({ id }) => driverQuery(id).queryKey);

export const useCreateDriver = () =>
  useDriverChange((body: DriverBody) => api<Driver>('/drivers', { body }));

export const useUpdateDriver = (id: string) =>
  useDriverChange((body: Partial<DriverBody> & { away?: DriverAway | null }) =>
    api<Driver>(pathOf(id), { method: 'PATCH', body }),
  );

/** The id comes with the photo, because a new driver has none before the first save. */
export const useSavePhoto = () =>
  useFleetChange(({ id, photo }: { id: string; photo: File | 'remove' }) =>
    photo === 'remove'
      ? api(`${pathOf(id)}/photo`, { method: 'DELETE' })
      : api<unknown>(`${pathOf(id)}/photo`, { method: 'PUT', body: fileBody(photo) }),
  );

export const useRemoveDriver = ({ id, name, usualVehicle }: Driver) =>
  useRemoval<Driver>(pathOf(id), {
    removed: i18n.t('drivers:done.removed', { name }),
    restored: (driver) =>
      usualVehicle && !driver.usualVehicle
        ? i18n.t('drivers:done.restoredFree', { name, vehicle: usualVehicle.name })
        : i18n.t('drivers:done.restored', { name }),
  });
