import { queryOptions } from '@tanstack/react-query';
import type { DepotDetails } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import { api } from '@/lib/api';
import { DEPOTS, retry } from '@/lib/fleet-cache';

/** The most rows the API gives at once. */
const MOST = 100;

/** Every depot of the company, for the map. */
export const allDepotsQuery = queryOptions({
  queryKey: [DEPOTS, 'all'],
  queryFn: async ({ signal }) => {
    const depots: DepotDetails[] = [];
    for (let page = 1; ; page++) {
      const { data, pagination } = await api<Page<DepotDetails>>('/depots', {
        query: { page, limit: MOST },
        signal,
      });
      depots.push(...data);
      if (page * MOST >= pagination.total) return depots;
    }
  },
  retry,
});
