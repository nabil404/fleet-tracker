import type { TrackerEvent } from '@tracker/types/trackers';
import { useTranslation } from 'react-i18next';
import { HistoryList, type HistoryLine } from '@/components/list/history-list';
import { formatDate, periodText } from '@/lib/format';
import { historyQuery } from '../queries';

/** The vehicles that the tracker was on, newest first. */
export function TrackerHistory({ id }: { id: string }) {
  const { t } = useTranslation('trackers');
  const line = (event: TrackerEvent): HistoryLine =>
    event.type === 'numberRenewed'
      ? {
          key: event.at,
          title: t('history.newNumber'),
          end: t('history.made', { at: formatDate(new Date(event.at)) }),
        }
      : {
          key: event.from,
          title: <span className="data">{event.vehicle.name}</span>,
          end: periodText(event.from, event.until),
        };
  return <HistoryList query={historyQuery(id)} empty={t('history.empty')} line={line} />;
}
