import type { InvitedRole } from '@tracker/types/company';
import { z } from 'zod';
import { addressDepots } from '@/lib/address-depots';
import { ALL_DEPOTS } from '@/lib/choices';

/** The roles to filter by and to give. Ownership is transferred instead. */
export const ROLES = ['admin', 'manager', 'dispatcher'] as const satisfies InvitedRole[];

/** The list's tabs, by their names in the API's counts. */
export const SHOW = ['all', 'active', 'invited', 'suspended'] as const;
export type Show = (typeof SHOW)[number];

/** What the address says about the list. The search text is not here: see ListLayout. */
const listSearch = z.object({
  show: z.enum(SHOW).exclude(['all']).optional().catch(undefined),
  role: z.enum(ROLES).optional().catch(undefined),
  depotId: addressDepots(z.union([z.uuid(), z.literal(ALL_DEPOTS)])),
  /** Left out for the first page. */
  page: z.int().min(2).optional().catch(undefined),
  /** The id of the user whose details are open. */
  user: z.uuid().optional().catch(undefined),
});
export type ListSearch = z.infer<typeof listSearch>;

export const validateListSearch = (search: Record<string, unknown>): ListSearch =>
  listSearch.parse(search);
