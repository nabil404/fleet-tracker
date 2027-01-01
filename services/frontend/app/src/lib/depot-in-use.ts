import type { DepotDetails } from '@tracker/types/depots';
import i18n from '@/i18n';

type Counts = Pick<DepotDetails, 'vehicleCount' | 'driverCount'> & { memberCount?: number };

/** Why a depot cannot be removed, such as "Move its 3 vehicles and 1 driver to another depot first". */
export function depotInUseText({ vehicleCount, driverCount, memberCount = 0 }: Counts): string {
  const things = [
    vehicleCount && i18n.t('common:inUse.vehicles', { count: vehicleCount }),
    driverCount && i18n.t('common:inUse.drivers', { count: driverCount }),
    memberCount && i18n.t('common:inUse.people', { count: memberCount }),
  ].filter((thing) => typeof thing === 'string');
  const list = new Intl.ListFormat(i18n.language).format(things);
  return i18n.t('common:inUse.text', { things: list });
}
