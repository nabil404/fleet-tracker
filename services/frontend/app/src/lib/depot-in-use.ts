import type { DepotDetails } from '@tracker/types/depots';
import i18n from '@/i18n';

/** Why a depot cannot be removed, such as "Move its 3 vehicles and 1 driver to another depot first". */
export function depotInUseText({
  vehicleCount,
  driverCount,
}: Pick<DepotDetails, 'vehicleCount' | 'driverCount'>): string {
  const vehicles = i18n.t('common:inUse.vehicles', { count: vehicleCount });
  const drivers = i18n.t('common:inUse.drivers', { count: driverCount });
  const both = i18n.t('common:inUse.both', { vehicles, drivers });
  const things = !driverCount ? vehicles : !vehicleCount ? drivers : both;
  return i18n.t('common:inUse.text', { things });
}
