import i18n from '@/i18n';

export function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const [first = '', last = ''] = [words[0], words.length > 1 ? words.at(-1) : ''];
  return [first, last].map((word) => Array.from(word)[0] ?? '').join('').toUpperCase();
}

/** Such as 09:41 AM. */
export const formatTime = (date: Date): string =>
  date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

/** Such as 21:41:05. */
export const formatExactTime = (date: Date): string => date.toLocaleTimeString('en-GB');

/** Such as Dec 28. */
export const formatDay = (date: Date): string =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** Such as Dec 28, or Dec 28, 2025 when that is not this year. */
export const formatDate = (date: Date, now = new Date()): string =>
  date.getFullYear() === now.getFullYear()
    ? formatDay(date)
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** Such as 5 min ago. After 30 days it is the date. */
export function formatAgo(date: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  // Also when the server's clock is a little ahead.
  if (minutes < 1) return i18n.t('common:ago.now');
  if (minutes < 60) return i18n.t('common:ago.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return i18n.t('common:ago.hours', { count: hours });
  const days = Math.floor(hours / 24);
  if (days <= 30) return i18n.t('common:ago.days', { count: days });
  return formatDate(date, now);
}

/** Such as North, Port or Hill. */
export const orList = (names: string[]): string =>
  new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(names);

/** GPS numbers, such as 23.7544, 90.4326. Four decimals are about ten metres. */
export const formatPlace = ({
  latitude,
  longitude,
}: {
  latitude: number;
  longitude: number;
}): string => `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

/** Such as Since Dec 28, or Dec 2 to Dec 28. */
export function periodText(from: string, until: string | null): string {
  const first = formatDate(new Date(from));
  return until
    ? i18n.t('common:period.until', { from: first, until: formatDate(new Date(until)) })
    : i18n.t('common:period.since', { from: first });
}
