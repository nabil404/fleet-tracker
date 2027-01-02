import type { ReactNode } from 'react';
import { LiveFleetContext } from '../hooks/live-fleet';
import { useRealtimeVehicles } from '../hooks/use-realtime-vehicles';

const REALTIME_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/realtime`;

/** Holds the one realtime connection. `onRefused` checks who is signed in now. */
export function LiveFleetProvider({
  onRefused,
  children,
}: {
  onRefused: () => Promise<void>;
  children: ReactNode;
}) {
  const fleet = useRealtimeVehicles(REALTIME_URL, onRefused);
  return <LiveFleetContext value={fleet}>{children}</LiveFleetContext>;
}
