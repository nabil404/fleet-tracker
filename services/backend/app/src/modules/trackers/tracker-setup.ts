import type { TrackerSetup } from '@tracker/types/trackers';

const ACCURACY = 'highest';
const INTERVAL_SECONDS = 30;
const HEARTBEAT_SECONDS = 300;

/**
 * The parameter names are the ones Traccar Client reads, in its configuration_service.dart.
 * It takes the server address from the part before the question mark.
 */
export function trackerSetup(number: string, gatewayUrl: string): TrackerSetup {
  const link = new URL(gatewayUrl);
  const serverUrl = link.href;
  link.search = new URLSearchParams({
    id: number,
    accuracy: ACCURACY,
    interval: String(INTERVAL_SECONDS),
    heartbeat: String(HEARTBEAT_SECONDS),
  }).toString();
  return {
    link: link.href,
    serverUrl,
    number,
    accuracy: ACCURACY,
    intervalSeconds: INTERVAL_SECONDS,
    heartbeatSeconds: HEARTBEAT_SECONDS,
  };
}
