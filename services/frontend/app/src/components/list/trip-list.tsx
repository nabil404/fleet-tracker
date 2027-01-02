import type { ListedTrip } from '@tracker/types/trips';
import { useTranslation } from 'react-i18next';
import { useNow } from '@/hooks/use-now';
import type { historyOf } from '@/lib/history';
import { departureText, drivenText } from '@/lib/trip-text';
import { HistoryList, type HistoryLine } from './history-list';

/** The Trips tab in a row's details: the planned trips, then those that have left. */
export function TripList<T extends ListedTrip>({
  query,
  who,
}: {
  query: ReturnType<typeof historyOf<T>>;
  /** The other half of a planned trip: its driver, or its vehicle. */
  who: (trip: T) => string;
}) {
  const { t } = useTranslation();
  const now = useNow();
  const line = (trip: T): HistoryLine => {
    const { id, from, to, startedAt, endedAt, departsAt, distanceKm } = trip;
    return {
      key: id,
      title: t('trip.path', { from, to }),
      note: startedAt ? drivenText(startedAt, endedAt, now) : who(trip),
      end: !startedAt ? (
        departureText(departsAt, now)
      ) : distanceKm === null ? null : (
        <span className="data">{t('trip.km', { km: Math.round(distanceKm) })}</span>
      ),
    };
  };
  return <HistoryList query={query} empty={t('trip.noneYet')} line={line} />;
}
