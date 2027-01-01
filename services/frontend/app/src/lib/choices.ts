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
/** Someone who drives now, for the value of a field. */
export const personChoice = ({ id, name, photoUrl }: Omit<VehicleDriver, 'phoneNumber'>): Choice => ({
  id,
  label: name,
  photoUrl,
});

const choicesOf = <T>({ data, pagination }: Page<T>, choice: (row: T) => Choice): Choices => {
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
const choicesQuery = (key: string[], ask: (signal: AbortSignal) => Promise<Choices>) =>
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

/** Vehicles without a tracker. A `depotId` leaves out those of other depots, here and below. */
export const freeVehiclesFor = (depotId?: string) => (q: string) =>
  choicesQuery([VEHICLES, 'free', depotId ?? '', q], async (signal) => {
    const query = { q: q || undefined, hasTracker: false, depotId, limit: MORE_SIZE };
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

/** Free drivers. A search finds the others too, and says why they cannot be picked. */
export const driversFor = (vehicleId?: string, depotId?: string) => (q: string) =>
  choicesQuery([DRIVERS, 'choices', vehicleId ?? '', depotId ?? '', q], async (signal) => {
    const query = { ...(q ? { q } : { show: 'free' }), depotId, limit: MORE_SIZE };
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

/** Vehicles that `driverId` can drive by day. The others say why not. */
export const dayVehiclesFor = (driverId?: string, depotId?: string) => (q: string) =>
  choicesQuery([VEHICLES, 'choices', driverId ?? '', depotId ?? '', q], async (signal) => {
    // The API cannot leave out those with a driver, so ask for many at once.
    const page = await api<VehicleList>('/vehicles', {
      query: { q: q || undefined, depotId, limit: MOST },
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
