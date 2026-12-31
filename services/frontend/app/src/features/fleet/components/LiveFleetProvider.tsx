import { useEffect, type ReactNode } from 'react';
import { LiveFleetContext } from '../hooks/live-fleet';
import { useRealtimeVehicles } from '../hooks/use-realtime-vehicles';

const REALTIME_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/realtime`;

/** Holds the one realtime connection. Calls `onRefused` when the session has ended. */
export function LiveFleetProvider({
  onRefused,
  children,
}: {
  onRefused: () => void;
  children: ReactNode;
}) {
  const fleet = useRealtimeVehicles(REALTIME_URL);
  useEffect(() => {
    if (fleet.status === 'refused') onRefused();
  }, [fleet.status, onRefused]);
  return <LiveFleetContext value={fleet}>{children}</LiveFleetContext>;
}
