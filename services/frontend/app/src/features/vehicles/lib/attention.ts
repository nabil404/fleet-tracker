import type { FleetVehicle } from '@tracker/types/vehicles';
import i18n from '@/i18n';
import type { Tone } from '@/lib/tone';

/** Service is due this many km ahead. */
const SERVICE_SOON_KM = 500;
/** A tracker can go on reporting without a GPS fix. Its last place is old after this long. */
const NO_FIX_MS = 15 * 60_000;

/** Kilometres until the next service, negative when it is late. Null when that is not known. */
export const kmToService = ({ odometerKm, nextServiceKm }: FleetVehicle): number | null =>
  odometerKm === null || nextServiceKm === null ? null : nextServiceKm - odometerKm;

function hasOldLocation({ status, tracker, lastPosition }: FleetVehicle): boolean {
  if (status === 'offline') return true;
  if (!tracker?.lastSignalAt || !lastPosition) return false;
  return Date.parse(tracker.lastSignalAt) - Date.parse(lastPosition.at) > NO_FIX_MS;
}

/** The one thing about a vehicle to look at first. The order is the order of urgency. */
export function attentionOf(vehicle: FleetVehicle): { text: string; tone: Tone } | undefined {
  const { status, papers, tracker } = vehicle;
  if (hasOldLocation(vehicle)) {
    return { text: i18n.t('vehicles:attention.locationOld'), tone: 'danger' };
  }
  for (const [state, tone] of [
    ['expired', 'danger'],
    ['expiring', 'warning'],
  ] as const) {
    const paper = papers.find((each) => each.status === state);
    if (paper) {
      const name = i18n.t(`vehicles:papers.${paper.kind}`);
      return { text: i18n.t(`vehicles:attention.${state}`, { paper: name }), tone };
    }
  }
  const left = kmToService(vehicle);
  if (left !== null && left <= SERVICE_SOON_KM && status !== 'inMaintenance') {
    return { text: i18n.t('vehicles:attention.service'), tone: 'accent' };
  }
  if (!tracker) return { text: i18n.t('vehicles:attention.noTracker'), tone: 'accent' };
  if (!tracker.lastSignalAt) return { text: i18n.t('vehicles:attention.noSignal'), tone: 'accent' };
  return undefined;
}
