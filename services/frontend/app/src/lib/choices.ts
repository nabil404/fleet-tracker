import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { Depot, DepotDetails } from '@tracker/types/depots';
import type { Driver, DriverList } from '@tracker/types/drivers';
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
/** Someone who drives now, for the value of a field. */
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

const idsOf = (depots: Depot[] | null) => depots?.map(({ id }) => id);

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

/** `vehicleId` is the vehicle that gets the driver. Its own drivers can swap shifts. */
export function driverChoice(driver: Driver, vehicleId: string | undefined): Choice {
  const { duty, assignment, license } = driver;
  const choice = personChoice(driver);
  if (duty === 'onLeave' || duty === 'absent') {
    return { ...choice, disabled: true, note: i18n.t(`common:choices.${duty}`) };
  }
  if (assignment && assignment.vehicle.id !== vehicleId) {
    const note = i18n.t('common:choices.onVehicle', { vehicle: assignment.vehicle.name });
    return { ...choice, disabled: true, note };
  }
  return license.status === 'expired'
    ? { ...choice, note: i18n.t('common:choices.licenseExpired') }
    : choice;
}

/** Free drivers in `depots`. A search finds the others too, and says why they cannot be picked. */
export const driversFor = (vehicleId: string | undefined, depots: Depot[] | null) => (q: string) =>
  choicesQuery([DRIVERS, 'choices', vehicleId ?? '', String(idsOf(depots)), q], async (signal) => {
    const query = { ...(q ? { q } : { show: 'free' }), depotId: idsOf(depots), limit: MORE_SIZE };
    const page = await api<DriverList>('/drivers', { query, signal });
    return choicesOf(page, (driver) => driverChoice(driver, vehicleId));
  });

export function dayVehicleChoice(vehicle: FleetVehicle, driverId: string | undefined): Choice {
  const { maintenance, dayDriver } = vehicle;
  const choice = vehicleChoice(vehicle);
  if (maintenance) {
    return { ...choice, disabled: true, note: i18n.t('common:choices.inMaintenance') };
  }
  return dayDriver && dayDriver.id !== driverId
    ? { ...choice, disabled: true, note: dayDriver.name }
    : choice;
}

/** Vehicles in `depots` that `driverId` can drive by day. The others say why not. */
export const dayVehiclesFor = (driverId: string | undefined, depots: Depot[] | null) => (q: string) =>
  choicesQuery([VEHICLES, 'choices', driverId ?? '', String(idsOf(depots)), q], async (signal) => {
    // The API cannot leave out those with a driver, so ask for many at once.
    const page = await api<VehicleList>('/vehicles', {
      query: { q: q || undefined, depotId: idsOf(depots), limit: MOST },
      signal,
    });
    return choicesOf(page, (vehicle) => dayVehicleChoice(vehicle, driverId));
  });

/** A depot whose id is in the address, for its name. */
export const depotNameQuery = (id: string) =>
  queryOptions({
    queryKey: [DEPOTS, 'name', id],
    queryFn: ({ signal }) => api<DepotDetails>(`/depots/${id}`, { signal }),
    retry,
  });
