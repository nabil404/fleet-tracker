import { useLiveFleet } from '@/realtime/live-fleet';
import { RealtimeMap } from '@/realtime/RealtimeMap';

export function DashboardPage() {
  const { vehicles, status } = useLiveFleet();
  return (
    <section
      aria-label="Live map"
      className="relative min-h-80 flex-1 overflow-hidden rounded-xl border bg-map-ground"
    >
      <div className="absolute inset-0">
        <RealtimeMap vehicles={vehicles} />
      </div>
      {status === 'live' && vehicles.length === 0 && (
        <p className="body absolute top-3 left-3 max-w-[calc(100%-80px)] rounded-lg border bg-card px-4 py-3">
          No positions yet. Start tracking on the phone.
        </p>
      )}
    </section>
  );
}
