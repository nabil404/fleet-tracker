import { z } from 'zod';

/** The list's tabs, by their names in the API's counts. */
export const SHOW = ['all', 'connected', 'waiting', 'offline', 'faulty', 'notLinked'] as const;
export type Show = (typeof SHOW)[number];

/**
 * What the address says about the list. It must never hold a tracker number, which works like a
 * key, so the search text is not here: people paste numbers into it.
 */
const listSearch = z.object({
  show: z.enum(SHOW).exclude(['all']).optional().catch(undefined),
  /** Left out for the first page. */
  page: z.int().min(2).optional().catch(undefined),
  /** The id of the tracker whose details are open. */
  tracker: z.uuid().optional().catch(undefined),
});
export type ListSearch = z.infer<typeof listSearch>;

export const validateListSearch = (search: Record<string, unknown>): ListSearch =>
  listSearch.parse(search);

/** The steps after the first one, which has its own address. */
export const SETUP_STEPS = ['app', 'signal', 'vehicle'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** The vehicle that the new tracker is for, when Set Up Tracker on a vehicle led here. */
const newSearch = z.object({ vehicle: z.uuid().optional().catch(undefined) });
const setupSearch = newSearch.extend({ step: z.enum(SETUP_STEPS).catch('app') });

export const validateNewSearch = (search: Record<string, unknown>): z.infer<typeof newSearch> =>
  newSearch.parse(search);
export const validateSetupSearch = (
  search: Record<string, unknown>,
): z.infer<typeof setupSearch> => setupSearch.parse(search);
