import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { DepotDetails } from '@tracker/types/depots';
import type { Page } from '@tracker/types/pagination';
import i18n from '@/i18n';
import { useFleetChange, useRemoval } from '@/hooks/use-fleet-change';
import { api } from '@/lib/api';
import { DEPOTS, LIST_SIZE, retry } from '@/lib/fleet-cache';
import type { DepotBody } from './lib/depot-form';

const pathOf = (id: string) => `/depots/${id}`;

export const depotListQuery = ({ q, page }: { q: string; page: number }) =>
  queryOptions({
    queryKey: [DEPOTS, 'list', { q, page }],
    queryFn: ({ signal }) =>
      api<Page<DepotDetails>>('/depots', {
        query: { q: q || undefined, page, limit: LIST_SIZE },
        signal,
      }),
    placeholderData: keepPreviousData,
    retry,
  });

export const depotQuery = (id: string) =>
  queryOptions({
    queryKey: [DEPOTS, 'one', id],
    queryFn: ({ signal }) => api<DepotDetails>(pathOf(id), { signal }),
    retry,
  });

const useDepotChange = <T>(change: (values: T) => Promise<DepotDetails>) =>
  useFleetChange(change, ({ id }) => depotQuery(id).queryKey);

export const useCreateDepot = () =>
  useDepotChange((body: DepotBody) => api<DepotDetails>('/depots', { body }));

export const useUpdateDepot = (id: string) =>
  useDepotChange((body: Partial<DepotBody>) =>
    api<DepotDetails>(pathOf(id), { method: 'PATCH', body }),
  );

export const useRemoveDepot = ({ id, name }: DepotDetails) =>
  useRemoval<DepotDetails>(pathOf(id), {
    removed: i18n.t('depots:done.removed', { name }),
    restored: () => i18n.t('depots:done.restored', { name }),
  });
