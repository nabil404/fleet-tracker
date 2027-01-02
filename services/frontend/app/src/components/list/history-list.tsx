import type { ReactNode } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { LinesSkeleton, PartSkeleton } from '@/components/page-skeleton';
import { EmptyPanel, Line, Lines } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { problemText } from '@/lib/fleet-problems';
import type { historyOf } from '@/lib/history';

export type HistoryLine = {
  key: string;
  title: ReactNode;
  /** Under the title. */
  note?: string;
  /** At the other end of the line. */
  end: ReactNode;
};

/** A list in a row's details, such as its history. */
export function HistoryList<T>({
  query,
  empty,
  line,
}: {
  query: ReturnType<typeof historyOf<T>>;
  empty: string;
  line: (row: T) => HistoryLine;
}) {
  const { t } = useTranslation();
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery(query);
  if (error && !data) return <EmptyPanel text={problemText(error)} />;
  if (!data) {
    return (
      <PartSkeleton>
        <LinesSkeleton />
      </PartSkeleton>
    );
  }
  const lines = data.pages.flatMap((page) => page.data).map(line);
  if (lines.length === 0) return <EmptyPanel text={empty} />;
  return (
    <>
      <Lines>
        {lines.map(({ key, title, note, end }) => (
          <Line key={key}>
            <div className="min-w-0">
              <p className="row-title wrap-anywhere">{title}</p>
              {note && <p className="caption text-muted-foreground">{note}</p>}
            </div>
            <span className="caption shrink-0 text-right text-muted-foreground">{end}</span>
          </Line>
        ))}
      </Lines>
      {hasNextPage && (
        <div className="flex border-t border-divider p-4">
          <Button
            variant="secondary"
            className="flex-1"
            busy={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {t('list.more')}
          </Button>
        </div>
      )}
    </>
  );
}
