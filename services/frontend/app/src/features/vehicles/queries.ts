import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type {
  DriverOfVehicle,
  Maintenance,
  PaperKind,
  VehicleDetails,
  VehicleList,
  VehicleTrip,
  VehicleType,
} from '@tracker/types/vehicles';
import i18n from '@/i18n';
import { useFleetChange, useRemoval } from '@/hooks/use-fleet-change';
import { api, apiUrl } from '@/lib/api';
import { fileBody } from '@/lib/files';
import { LIST_SIZE, retry, VEHICLES } from '@/lib/fleet-cache';
import { historyOf } from '@/lib/history';
import type { Show } from './lib/search';
import type { VehicleBody, VehicleChanges } from './lib/vehicle-form';

/** Vehicles move and go offline by themselves. */
const REFRESH_EVERY = 30_000;

const pathOf = (id: string) => `/vehicles/${id}`;
const paperPath = (id: string, kind: PaperKind) => `${pathOf(id)}/papers/${kind}/file`;
export const paperUrl = (id: string, kind: PaperKind) => apiUrl(paperPath(id, kind));

export const vehicleListQuery = ({
  q,
  show,
  type,
  depotIds,
  page,
}: {
  q: string;
  show: Show;
  type: VehicleType | undefined;
  depotIds: string[] | undefined;
  page: number;
}) =>
  queryOptions({
    queryKey: [VEHICLES, 'list', { q, show, type, depotIds, page }],
    queryFn: ({ signal }) =>
      api<VehicleList>('/vehicles', {
        query: {
          q: q || undefined,
          show: show === 'all' ? undefined : show,
          type,
          depotId: depotIds,
          page,
          limit: LIST_SIZE,
        },
        signal,
      }),
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_EVERY,
    retry,
  });

export const vehicleQuery = (id: string) =>
  queryOptions({
    queryKey: [VEHICLES, 'one', id],
    queryFn: ({ signal }) => api<VehicleDetails>(pathOf(id), { signal }),
    refetchInterval: REFRESH_EVERY,
    retry,
  });

/** The ID to suggest for a new vehicle. */
export const nextNameQuery = (type: VehicleType) =>
  queryOptions({
    queryKey: [VEHICLES, 'next-name', type],
    queryFn: ({ signal }) =>
      api<{ name: string }>('/vehicles/next-name', { query: { type }, signal }),
    retry,
  });

export const maintenanceQuery = (id: string) =>
  historyOf<Maintenance>([VEHICLES, 'maintenance', id], `${pathOf(id)}/maintenance`);

export const vehicleTripsQuery = (id: string) =>
  historyOf<VehicleTrip>([VEHICLES, 'trips', id], `${pathOf(id)}/trips`);

export const vehicleDriversQuery = (id: string) =>
  historyOf<DriverOfVehicle>([VEHICLES, 'drivers', id], `${pathOf(id)}/drivers`);

const useVehicleChange = <T>(change: (values: T) => Promise<VehicleDetails>) =>
  useFleetChange(change, ({ id }) => vehicleQuery(id).queryKey);

export const useCreateVehicle = () =>
  useVehicleChange((body: VehicleBody) => api<VehicleDetails>('/vehicles', { body }));

export const useUpdateVehicle = (id: string) =>
  useVehicleChange((body: VehicleChanges) =>
    api<VehicleDetails>(pathOf(id), { method: 'PATCH', body }),
  );

export const useStartMaintenance = (id: string) =>
  useVehicleChange((body: { reason: string; expectedBackOn: string }) =>
    api<VehicleDetails>(`${pathOf(id)}/maintenance`, { body }),
  );

export const useReturnToService = (id: string) =>
  useVehicleChange(() =>
    api<VehicleDetails>(`${pathOf(id)}/return-to-service`, { method: 'POST' }),
  );

/** The id comes with the scan, because a new vehicle has none before the first save. */
export const useSavePaper = () =>
  useFleetChange(({ id, kind, file }: { id: string; kind: PaperKind; file: File }) =>
    api<unknown>(paperPath(id, kind), { method: 'PUT', body: fileBody(file) }),
  );

export const useRemoveVehicle = (vehicle: VehicleDetails) => {
  const { id, name } = vehicle;
  return useRemoval<VehicleDetails>(pathOf(id), {
    removed: i18n.t('vehicles:done.removed', { name }),
    restored: (back) => {
      const lost = (['usualDriver', 'tracker'] as const).some(
        (link) => vehicle[link] && !back[link],
      );
      return i18n.t(lost ? 'vehicles:done.restoredLess' : 'vehicles:done.restored', { name });
    },
  });
};
