import { infiniteQueryOptions } from '@tanstack/react-query';
import type { Page } from '@tracker/types/pagination';
import { api } from './api';
import { MORE_SIZE, retry } from './fleet-cache';

/** A history that Show More makes longer. HistoryList shows it. */
export const historyOf = <T>(queryKey: string[], path: string) =>
  infiniteQueryOptions({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      api<Page<T>>(path, { query: { page: pageParam, limit: MORE_SIZE }, signal }),
    initialPageParam: 1,
    getNextPageParam: ({ pagination: { page, limit, total } }) =>
      page * limit < total ? page + 1 : undefined,
    retry,
  });
