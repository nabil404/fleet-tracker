import type { DepotDetails } from '@tracker/types/depots';
import { z } from 'zod';
import i18n from '@/i18n';

const problem = (key: 'name' | 'address' | 'coordinate') => ({
  error: () => i18n.t(`depots:problems.${key}`),
});
const coordinate = (most: number) =>
  z
    .string()
    .trim()
    .refine((value) => value !== '' && Math.abs(Number(value)) <= most, problem('coordinate'));

export const depotForm = z.object({
  name: z.string().trim().min(1, problem('name')),
  address: z.string().trim().min(1, problem('address')),
  latitude: coordinate(90),
  longitude: coordinate(180),
});
export type DepotForm = z.infer<typeof depotForm>;

export type DepotBody = Pick<DepotDetails, 'name' | 'address' | 'location'>;

export const formOf = (depot?: DepotBody): DepotForm => ({
  name: depot?.name ?? '',
  address: depot?.address ?? '',
  latitude: depot ? String(depot.location.latitude) : '',
  longitude: depot ? String(depot.location.longitude) : '',
});

export const bodyOf = ({ name, address, latitude, longitude }: DepotForm): DepotBody => ({
  name,
  address,
  location: { latitude: Number(latitude), longitude: Number(longitude) },
});
