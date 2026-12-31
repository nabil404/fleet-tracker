import { z } from 'zod';

/** The longest search the API takes. */
export const MAX_SEARCH = 100;

/** The search text of a list that has it in the address. The router reads `q=25` as a number. */
export const addressSearchText = z
  .union([z.string(), z.number().transform(String)])
  .pipe(z.string().trim().min(1).max(MAX_SEARCH))
  .optional()
  .catch(undefined);
