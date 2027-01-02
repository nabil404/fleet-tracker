import i18n from '@/i18n';
import { formatDate } from './format';

/** Such as 1:00 PM. */
const clock = (date: Date) =>
  date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const daysFrom = (now: Date, date: Date) => {
  const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate());
  return Math.round((midnight(date).getTime() - midnight(now).getTime()) / 86_400_000);
};

/** Such as 1:00 PM today, and Dec 28, 1:00 PM on another day. For the middle of a sentence. */
export function timeText(iso: string, now: Date): string {
  const date = new Date(iso);
  return daysFrom(now, date) === 0 ? clock(date) : `${formatDate(date, now)}, ${clock(date)}`;
}

/** Such as Today, 1:00 PM. With `next` it is Next trip today, 1:00 PM. */
export function departureText(iso: string, now: Date, style: 'when' | 'next' = 'when'): string {
  const date = new Date(iso);
  const days = daysFrom(now, date);
  const day = ({ '-1': 'yesterday', 0: 'today', 1: 'tomorrow' } as const)[days] ?? 'other';
  return i18n.t(`common:trip.${style}.${day}`, { date: formatDate(date, now), time: clock(date) });
}

/** The same, but only 1:00 PM today. */
export const shortDepartureText = (iso: string, now: Date): string =>
  daysFrom(now, new Date(iso)) === 0 ? clock(new Date(iso)) : departureText(iso, now);

/** When a trip drove, such as 6:10 AM to 7:25 AM, or Started 8:05 AM while it is on the road. */
export function drivenText(startedAt: string, endedAt: string | null, now: Date): string {
  if (!endedAt) return i18n.t('common:trip.started', { time: timeText(startedAt, now) });
  return i18n.t('common:trip.period', {
    from: shortDepartureText(startedAt, now),
    until: timeText(endedAt, new Date(startedAt)),
  });
}
