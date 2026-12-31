import { useEffect, useRef, type ReactNode } from 'react';
import type { Page } from '@tracker/types/pagination';
import { useTranslation } from 'react-i18next';
import { EmptyPanel, Panel } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { problemText } from '@/lib/fleet-problems';
import { lastPage } from '@/lib/last-page';
import { Pager, type Things } from './pager';

/** Whether the top of a list is above <main>, or behind the toolbar there. */
function startsOutOfView(list: HTMLElement): boolean {
  const main = list.closest('main');
  if (!main) return false;
  const covered = parseFloat(getComputedStyle(main).scrollPaddingTop) || 0;
  return list.getBoundingClientRect().top < main.getBoundingClientRect().top + covered;
}

/** One page of a list, with what stands in for it while there is nothing to show. */
export function ListPanel<T>({
  title,
  things,
  head,
  page,
  result: { data, error, refetch },
  filtered,
  noMatch,
  empty,
  onPage,
  onClear,
  children,
}: {
  title: string;
  things: Things;
  /** The tabs, or a title. */
  head: ReactNode;
  /** The page that the address asks for. */
  page: number;
  result: { data: Page<T> | undefined; error: Error | null; refetch: () => unknown };
  filtered: boolean;
  noMatch: string;
  empty: string;
  /** Gets undefined for the first page, which the address leaves out. */
  onPage: (page: number | undefined) => void;
  onClear: () => void;
  children: (rows: T[]) => ReactNode;
}) {
  const { t } = useTranslation();
  const panel = useRef<HTMLElement>(null);
  const rows = data?.data ?? [];

  // After a removal, or an old address.
  const last = data && lastPage(data.pagination);
  const tooFar = last !== undefined && data?.pagination.page === page && page > last;
  const goTo = useRef(onPage);
  useEffect(() => {
    goTo.current = onPage;
  });
  useEffect(() => {
    if (tooFar) goTo.current(last > 1 ? last : undefined);
  }, [tooFar, last]);

  return (
    <Panel ref={panel} aria-label={title} className="scroll-mt-3">
      {head}
      {rows.length > 0 && children(rows)}
      {!data && (
        <EmptyPanel text={error ? problemText(error) : t('loading')}>
          {error && (
            <Button variant="secondary" onClick={() => void refetch()}>
              {t('tryAgain')}
            </Button>
          )}
        </EmptyPanel>
      )}
      {data && rows.length === 0 && !tooFar && (
        <EmptyPanel text={filtered ? noMatch : empty}>
          {filtered && (
            <Button variant="secondary" onClick={onClear}>
              {t('list.clearFilters')}
            </Button>
          )}
        </EmptyPanel>
      )}
      {data && rows.length > 0 && (
        <Pager
          things={things}
          pagination={data.pagination}
          onPick={(to) => {
            onPage(to > 1 ? to : undefined);
            // On a phone the list is long, and the pager is at its end.
            if (panel.current && startsOutOfView(panel.current)) {
              panel.current.scrollIntoView({ block: 'start' });
            }
          }}
        />
      )}
    </Panel>
  );
}
