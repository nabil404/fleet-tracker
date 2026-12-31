import { z } from 'zod';

/** What the address says about the list. The search text is not here: see ListLayout. */
const listSearch = z.object({
  /** Left out for the first page. */
  page: z.int().min(2).optional().catch(undefined),
  /** The id of the depot that the map shows. */
  depot: z.uuid().optional().catch(undefined),
});
export type ListSearch = z.infer<typeof listSearch>;

export const validateListSearch = (search: Record<string, unknown>): ListSearch =>
  listSearch.parse(search);
