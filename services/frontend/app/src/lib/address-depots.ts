import { z } from 'zod';

/** The most depots the API takes in one filter. */
const MOST = 100;

/** The depots that limit a list, in the address. `id` is what may stand there for one. */
export const addressDepots = (id: z.ZodType<string, string>) =>
  z
    .union([id.transform((one) => [one]), z.array(id).min(1).max(MOST)])
    .optional()
    .catch(undefined);
