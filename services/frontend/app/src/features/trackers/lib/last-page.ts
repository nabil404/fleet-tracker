import type { Page } from '@tracker/types/pagination';

/** An empty list still has a first page. */
export const lastPage = ({ limit, total }: Page<unknown>['pagination']): number =>
  Math.max(1, Math.ceil(total / limit));
