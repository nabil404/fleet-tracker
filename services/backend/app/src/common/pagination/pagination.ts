import { z } from 'zod';

/** The query parameters of every list. Spread it into the list's own query schema. */
export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1).describe('The first page is 1.'),
  limit: z.coerce.number().int().min(1).max(100).default(20).describe('Items on a page.'),
};

export type PageRequest = { page: number; limit: number };

export const offsetOf = ({ page, limit }: PageRequest) => (page - 1) * limit;

/** The body of a list: Page<T> in @tracker/types. */
export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z.array(item),
    pagination: z
      .object({
        page: z.int(),
        limit: z.int(),
        total: z.int().describe('How many there are on all pages together.'),
      })
      .meta({ id: 'Pagination' }),
  });

/** A true or false query parameter. */
export const flag = z.enum(['true', 'false']).transform((value) => value === 'true');

export const searchText = z.string().trim().max(100);
