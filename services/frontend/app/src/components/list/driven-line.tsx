import type { ReactNode } from 'react';
import type { DrivenTrip } from '@tracker/types/trips';
import i18n from '@/i18n';
import { toneText } from '@/lib/tone';
import { departureText } from '@/lib/trip-text';
import type { HistoryLine } from './history-list';

/** One trip in the history of a vehicle or driver. `title` is the other half of the trip. */
export const drivenLine = (trip: DrivenTrip, title: ReactNode, now: Date): HistoryLine => ({
  key: trip.id,
  title,
  note: i18n.t('common:trip.path', trip),
  end: trip.drivingNow ? (
    <span className={toneText.success}>{i18n.t('common:drivingNow')}</span>
  ) : (
    departureText(trip.startedAt, now)
  ),
});
