import type { Depot } from '@tracker/types/depots';
import { z } from 'zod';

export const depotSchema = z
  .object({ id: z.uuid(), name: z.string() })
  .meta({ id: 'Depot' }) satisfies z.ZodType<Depot>;
