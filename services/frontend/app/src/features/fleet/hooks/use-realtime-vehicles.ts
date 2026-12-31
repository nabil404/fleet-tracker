import { useEffect, useMemo, useState } from 'react';
import type { PublicVehicle, RealtimeCloseCode, RealtimeMessage } from '@tracker/types/realtime';
import { applyMessage, type Vehicles } from '../lib/vehicle-state';

/** `refused` means the session has ended, so the hook has stopped trying. */
export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'refused';

const REFUSED: readonly number[] = [4401, 4403] satisfies RealtimeCloseCode[];
const FIRST_DELAY_MS = 1_000;
const LONGEST_DELAY_MS = 30_000;

/** Keeps a realtime connection open and returns every vehicle's newest position. */
export function useRealtimeVehicles(url: string): {
  vehicles: PublicVehicle[];
  status: RealtimeStatus;
} {
  const [state, setState] = useState<Vehicles>(new Map());
  const [status, setStatus] = useState<RealtimeStatus>('connecting');

  useEffect(() => {
    const page = new AbortController();
    let socket: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    let delay = FIRST_DELAY_MS;

    function connect() {
      socket = new WebSocket(url);
      socket.addEventListener(
        'message',
        (event) => {
          const message = JSON.parse(event.data) as RealtimeMessage;
          setState((current) => applyMessage(current, message));
          if (message.type === 'snapshot') {
            delay = FIRST_DELAY_MS;
            setStatus('live');
          }
        },
        { signal: page.signal },
      );
      // A failed connection also ends with a close event.
      socket.addEventListener(
        'close',
        ({ code }) => {
          if (REFUSED.includes(code)) {
            setStatus('refused');
            return;
          }
          setStatus('reconnecting');
          timer = setTimeout(connect, delay);
          delay = Math.min(delay * 2, LONGEST_DELAY_MS);
        },
        { signal: page.signal },
      );
    }

    connect();
    return () => {
      page.abort();
      clearTimeout(timer);
      socket.close();
    };
  }, [url]);

  const vehicles = useMemo(() => [...state.values()], [state]);
  return { vehicles, status };
}
