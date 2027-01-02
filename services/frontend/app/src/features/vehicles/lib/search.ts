import { z } from 'zod';
import { addressDepots } from '@/lib/address-depots';
import { addressSearchText } from '@/lib/search-text';

/** The list's tabs, by their names in the API's counts. */
export const SHOW = [
  'all',
  'available',
  'active',
  'inMaintenance',
  'offline',
  'papersExpiring',
] as const;
export type Show = (typeof SHOW)[number];

export const VEHICLE_TYPES = ['truck', 'coveredVan'] as const;

/** What the address says about the list. */
const listSearch = z.object({
  q: addressSearchText,
  show: z.enum(SHOW).exclude(['all']).optional().catch(undefined),
  type: z.enum(VEHICLE_TYPES).optional().catch(undefined),
  depotId: addressDepots(z.uuid()),
  /** Left out for the first page. */
  page: z.int().min(2).optional().catch(undefined),
  /** The id of the vehicle whose details are open. */
  vehicle: z.uuid().optional().catch(undefined),
});
export type ListSearch = z.infer<typeof listSearch>;

export const validateListSearch = (search: Record<string, unknown>): ListSearch =>
  listSearch.parse(search);
