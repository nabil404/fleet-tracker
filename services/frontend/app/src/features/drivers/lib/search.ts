import { z } from 'zod';
import { addressDepots } from '@/lib/address-depots';

/** The list's tabs, by their names in the API's counts. */
export const SHOW = ['all', 'onTheRoad', 'free', 'onLeave', 'absent', 'licenseExpiring'] as const;
export type Show = (typeof SHOW)[number];

/** What the address says about the list. The search text is not here: see ListLayout. */
const listSearch = z.object({
  show: z.enum(SHOW).exclude(['all']).optional().catch(undefined),
  /** Left out for the first page. */
  page: z.int().min(2).optional().catch(undefined),
  depotId: addressDepots(z.uuid()),
  /** The id of the driver whose details are open. */
  driver: z.uuid().optional().catch(undefined),
});
export type ListSearch = z.infer<typeof listSearch>;

export const validateListSearch = (search: Record<string, unknown>): ListSearch =>
  listSearch.parse(search);
