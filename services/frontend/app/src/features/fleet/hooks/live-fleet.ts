import { createContext, use } from 'react';
import type { useRealtimeVehicles } from './use-realtime-vehicles';

type LiveFleet = ReturnType<typeof useRealtimeVehicles>;

/** LiveFleetProvider provides it, so that every tab shares one realtime connection. */
export const LiveFleetContext = createContext<LiveFleet | null>(null);

export function useLiveFleet(): LiveFleet {
  const fleet = use(LiveFleetContext);
  if (!fleet) throw new Error('useLiveFleet needs a LiveFleetContext above it');
  return fleet;
}
