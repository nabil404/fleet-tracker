import { RealtimeMap } from './realtime/RealtimeMap';
import { useRealtimeVehicles, type RealtimeStatus } from './realtime/use-realtime-vehicles';

const REALTIME_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/realtime`;

const statusText: Record<RealtimeStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  reconnecting: 'Connection lost. Reconnecting…',
};

export default function App() {
  const { vehicles, status } = useRealtimeVehicles(REALTIME_URL);
  const isEmpty = status === 'live' && vehicles.length === 0;

  return (
    <main>
      <RealtimeMap vehicles={vehicles} />
      <div className={`status ${status}`} role="status">
        {statusText[status]}
        {isEmpty && <p>No positions yet. Start tracking on the phone.</p>}
      </div>
    </main>
  );
}
