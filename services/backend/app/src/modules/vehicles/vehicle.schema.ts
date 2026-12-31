import type { Vehicle } from '@tracker/types/trackers';
import { z } from 'zod';

/** Names a vehicle in another record, such as a tracker. */
export const vehicleSchema = z
  .object({ id: z.uuid(), name: z.string().describe('Its ID on screen, such as TRK-1042.') })
  .meta({ id: 'Vehicle' }) satisfies z.ZodType<Vehicle>;
