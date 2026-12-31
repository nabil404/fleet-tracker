import { useInfiniteQuery } from '@tanstack/react-query';
import type { TrackerEvent } from '@tracker/types/trackers';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/format';
import { problemText } from '../lib/tracker-text';
import { historyQuery } from '../queries';
import { EmptyPanel, Line, Lines } from './Panel';

const day = (time: string) => formatDate(new Date(time));

function useEventText() {
  const { t } = useTranslation('trackers');
  return (event: TrackerEvent): { title: string; text: string } => {
    if (event.type === 'numberRenewed') {
      return { title: t('history.newNumber'), text: t('history.made', { at: day(event.at) }) };
    }
    const { vehicle, from, until } = event;
    return {
      title: vehicle.name,
      text: until
        ? t('history.until', { from: day(from), until: day(until) })
        : t('history.since', { from: day(from) }),
    };
  };
}

/** The vehicles that the tracker was on, newest first. */
export function TrackerHistory({ id }: { id: string }) {
  const { t } = useTranslation('trackers');
  const eventText = useEventText();
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery(
    historyQuery(id),
  );
  if (!data) return <EmptyPanel text={error ? problemText(error) : t('loading')} />;
  const events = data.pages.flatMap((page) => page.data);
  if (events.length === 0) return <EmptyPanel text={t('history.empty')} />;
  return (
    <>
      <Lines>
        {events.map((event) => {
          const { title, text } = eventText(event);
          return (
            <Line key={event.type === 'vehicle' ? event.from : event.at}>
              <span className="row-title min-w-0 wrap-anywhere">{title}</span>
              <span className="caption shrink-0 text-muted-foreground">{text}</span>
            </Line>
          );
        })}
      </Lines>
      {hasNextPage && (
        <div className="flex border-t border-divider p-4">
          <Button
            variant="secondary"
            className="flex-1"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {t('history.more')}
          </Button>
        </div>
      )}
    </>
  );
}
