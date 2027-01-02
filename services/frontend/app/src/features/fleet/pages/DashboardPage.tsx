import { useQuery } from '@tanstack/react-query';
import type { DepotDetails } from '@tracker/types/depots';
import { useTranslation } from 'react-i18next';
import { MapBoundary } from '@/lib/map/map-boundary';
import { useLiveFleet } from '../hooks/live-fleet';
import { RealtimeMap } from '../components/RealtimeMap';
import { allDepotsQuery } from '../queries';

/** One value, so that the map does not redraw while they load. */
const NONE: DepotDetails[] = [];

export function DashboardPage() {
  const { t } = useTranslation('fleet');
  const { vehicles, status } = useLiveFleet();
  const { data: depots = NONE } = useQuery(allDepotsQuery);
  return (
    <section
      aria-label={t('map')}
      className="relative min-h-80 flex-1 overflow-hidden rounded-xl border bg-map-ground"
    >
      <div className="absolute inset-0">
        <MapBoundary>
          <RealtimeMap vehicles={vehicles} depots={depots} />
        </MapBoundary>
      </div>
      {status === 'live' && vehicles.length === 0 && (
        <p className="body absolute top-3 left-3 max-w-[calc(100%-80px)] rounded-lg border bg-card px-4 py-3">
          {t('empty')}
        </p>
      )}
    </section>
  );
}
