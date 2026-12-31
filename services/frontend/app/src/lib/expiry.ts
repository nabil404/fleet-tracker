import type { ExpiryStatus } from '@tracker/types/drivers';
import type { Paper } from '@tracker/types/vehicles';
import i18n from '@/i18n';
import type { Tone } from './tone';

const DAY = 24 * 60 * 60_000;
const DAYS_IN_MONTH = 30.4;
const SOON = 30;

/** Noon on a date such as 2027-05-31, where the person is. `new Date` alone would take UTC. */
export const dateOf = (day: string): Date => new Date(`${day}T12:00`);

function daysTo(day: string): number {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Math.round((dateOf(day).getTime() - today.getTime()) / DAY);
}

/** Such as "Expires in 6 days" or "Expired 2 days ago". */
export function expiryText(day: string): string {
  const days = daysTo(day);
  if (days < 0) return i18n.t('common:expiry.expired', { count: -days });
  if (days === 0) return i18n.t('common:expiry.today');
  return i18n.t('common:expiry.expires', { count: days });
}

export function licenseText({
  expiresOn,
  status,
}: {
  expiresOn: string;
  status: ExpiryStatus;
}): string {
  if (status !== 'valid') return expiryText(expiresOn);
  const months = Math.max(1, Math.floor(daysTo(expiresOn) / DAYS_IN_MONTH));
  return months < 24
    ? i18n.t('common:expiry.validMonths', { count: months })
    : i18n.t('common:expiry.validYears', { count: Math.floor(months / 12) });
}

export function paperText({ expiresOn, status }: Pick<Paper, 'expiresOn' | 'status'>): string {
  if (!expiresOn) return i18n.t('common:notAdded');
  return status === 'valid' ? i18n.t('common:expiry.inDate') : expiryText(expiresOn);
}

/** For a date in a form. A saved record has its status from the API, which knows the company's day. */
export function expiryStatus(day: string): ExpiryStatus {
  const days = daysTo(day);
  return days < 0 ? 'expired' : days <= SOON ? 'expiring' : 'valid';
}

/** Undefined for the usual colour of text. */
export const expiryTone = (status: Paper['status']): Tone | undefined =>
  status === 'expired' ? 'danger' : status === 'expiring' ? 'warning' : undefined;
