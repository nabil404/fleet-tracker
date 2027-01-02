import type { Depot, DepotDetails } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import { z } from 'zod';
import { pageQuery, pageSchema, searchText } from '@/common/pagination/pagination';

/** Names a depot in another record, such as a driver. */
export const depotSchema = z
  .object({ id: z.uuid(), name: z.string() })
  .meta({ id: 'Depot' }) satisfies z.ZodType<Depot>;

export const depotDetailsSchema = depotSchema
  .extend({
    address: z.string(),
    location: z.object({ latitude: z.number(), longitude: z.number() }),
    vehicleCount: z.int().describe('How many vehicles belong to it now.'),
    driverCount: z.int().describe('How many drivers belong to it now.'),
  })
  .meta({ id: 'DepotDetails' }) satisfies z.ZodType<DepotDetails>;

export const depotListSchema = pageSchema(depotDetailsSchema).meta({
  id: 'DepotList',
}) satisfies z.ZodType<Page<DepotDetails>>;

export const depotQuerySchema = z.object({
  ...pageQuery,
  q: searchText.optional().describe('Part of the name or the address.'),
});
export type DepotQuery = z.infer<typeof depotQuerySchema>;

export const newDepotSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    address: z.string().trim().min(1).max(200),
    location: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
  })
  .meta({ id: 'NewDepot' });
export type NewDepot = z.infer<typeof newDepotSchema>;

export const depotChangesSchema = newDepotSchema
  .partial()
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    error: 'Nothing to change',
  })
  .meta({ id: 'DepotChanges' });
export type DepotChanges = z.infer<typeof depotChangesSchema>;

/** Limits a list to one depot, or to several when the query repeats it. */
export const depotIdsQuery = z
  .union([z.uuid(), z.array(z.uuid()).max(100)])
  .transform((ids) => [ids].flat())
  .optional()
  .describe('Repeat it for more than one depot.');
