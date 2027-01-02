import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { Depot, DepotDetails } from '@tracker/types/depots';
import type { DriverList } from '@tracker/types/drivers';
import type { Page } from '@tracker/types/pagination';
import type { TrackerList, Vehicle } from '@tracker/types/trackers';
import type { FleetVehicle, VehicleDriver, VehicleList } from '@tracker/types/vehicles';
import i18n from '@/i18n';
import { api } from './api';
import { trackerNumber } from './tracker-number';
import { DEPOTS, DRIVERS, MORE_SIZE, retry, TRACKERS, VEHICLES } from './fleet-cache';

/** The most rows the API gives at once, for a list that must be filtered here. */
const MOST = 100;

export type Choice = {
  id: string;
  label: string;
  /** Beside the label in the list, such as why it cannot be picked. */
  note?: string;
  disabled?: boolean;
  /** Only for a person. Null shows the silhouette. */
  photoUrl?: string | null;
};
/** What a SearchPicker offers. `more` says that there are others, which a search can find. */
export type Choices = { choices: Choice[]; more: boolean };

export const vehicleChoice = ({ id, name }: Vehicle): Choice => ({ id, label: name });
export const depotChoice = ({ id, name }: Depot): Choice => ({ id, label: name });
/** Stands for every depot, also in the API's filter of users. */
export const ALL_DEPOTS = 'all';
export const allDepots = (): Choice => ({ id: ALL_DEPOTS, label: i18n.t('common:depotFilter.all') });
/** Adds the choice, or takes it out. By name, so that the order says nothing about the clicks. */
export const toggled = (picked: Choice[], choice: Choice): Choice[] =>
  picked.some(({ id }) => id === choice.id)
    ? picked.filter(({ id }) => id !== choice.id)
    : [...picked, choice].sort((a, b) => a.label.localeCompare(b.label));
/** What a new record starts with: the person's own depot, when they have just one. */
export const onlyDepot = (own?: Depot[] | null): Choice | null =>
  own?.length === 1 ? depotChoice(own[0]) : null;
/** A driver, for the value of a field. */
export const personChoice = ({ id, name, photoUrl }: Omit<VehicleDriver, 'phoneNumber'>): Choice => ({
  id,
  label: name,
  photoUrl,
});

export const choicesOf = <T>({ data, pagination }: Page<T>, choice: (row: T) => Choice): Choices => {
  const choices = data.map(choice);
  return {
    choices: [
      ...choices.filter(({ disabled }) => !disabled),
      ...choices.filter(({ disabled }) => disabled),
    ],
    more: pagination.total > data.length,
  };
};

/** The options that every search field needs. */
export const choicesQuery = (key: string[], ask: (signal: AbortSignal) => Promise<Choices>) =>
  queryOptions({
    queryKey: key,
    queryFn: ({ signal }) => ask(signal),
    placeholderData: keepPreviousData,
    retry,
  });

export const depotsQuery = (q: string) =>
  choicesQuery([DEPOTS, 'choices', q], async (signal) => {
    const query = { q: q || undefined, limit: MORE_SIZE };
    return choicesOf(await api<Page<DepotDetails>>('/depots', { query, signal }), depotChoice);
  });

/** The depots someone may change, without asking the API. Null is every depot, here and below. */
export const ownDepotsQuery = (own: Depot[]) => (q: string) =>
  choicesQuery([DEPOTS, 'own', ...idsOf(own)!, q], () => {
    const found = own.filter(({ name }) => name.toLowerCase().includes(q.toLowerCase()));
    return Promise.resolve({ choices: found.map(depotChoice), more: false });
  });

const idsOf = (depots: { id: string }[] | null) => depots?.map(({ id }) => id);

/** Vehicles without a tracker, in `depots`. */
export const freeVehiclesFor = (depots: Depot[] | null) => (q: string) =>
  choicesQuery([VEHICLES, 'free', String(idsOf(depots)), q], async (signal) => {
    const query = { q: q || undefined, hasTracker: false, depotId: idsOf(depots), limit: MORE_SIZE };
    return choicesOf(await api<Page<Vehicle>>('/vehicles', { query, signal }), vehicleChoice);
  });

/** Trackers that can go on a vehicle: on none now, and not faulty. */
export const spareTrackersQuery = (q: string) =>
  choicesQuery([TRACKERS, 'spare', q], async (signal) => {
    // The API cannot leave out the faulty ones, so ask for many at once.
    const query = { q: q || undefined, linked: false, limit: MOST };
    const page = await api<TrackerList>('/trackers', { query, signal });
    const spare = page.data.filter(({ status }) => status !== 'faulty');
    return {
      choices: spare.map(({ id, status, ...number }) => ({
        id,
        label: `${trackerNumber(number)} (${i18n.t(`trackers:status.${status}`)})`,
      })),
      more: page.pagination.total > page.data.length,
    };
  });

/** Who can be the usual driver of a vehicle: everyone in `depots`, also someone away today. */
export const usualDriversFor = (depots: { id: string }[] | null) => (q: string) =>
  choicesQuery([DRIVERS, 'choices', String(idsOf(depots)), q], async (signal) => {
    const query = { q: q || undefined, depotId: idsOf(depots), limit: MORE_SIZE };
    return choicesOf(await api<DriverList>('/drivers', { query, signal }), personChoice);
  });

/** Names the usual driver that the vehicle has now, because picking it replaces them. */
export function usualVehicleChoice(vehicle: FleetVehicle, driverId: string | undefined): Choice {
  const { usualDriver } = vehicle;
  const choice = vehicleChoice(vehicle);
  return usualDriver && usualDriver.id !== driverId
    ? { ...choice, note: usualDriver.name }
    : choice;
}

/** The vehicles in `depots`, for the usual one of `driverId`. */
export const usualVehiclesFor = (driverId: string | undefined, depots: Depot[] | null) => (q: string) =>
  choicesQuery([VEHICLES, 'choices', driverId ?? '', String(idsOf(depots)), q], async (signal) => {
    const query = { q: q || undefined, depotId: idsOf(depots), limit: MORE_SIZE };
    const page = await api<VehicleList>('/vehicles', { query, signal });
    return choicesOf(page, (vehicle) => usualVehicleChoice(vehicle, driverId));
  });

/** A depot whose id is in the address, for its name. */
export const depotNameQuery = (id: string) =>
  queryOptions({
    queryKey: [DEPOTS, 'name', id],
    queryFn: ({ signal }) => api<DepotDetails>(`/depots/${id}`, { signal }),
    retry,
  });
