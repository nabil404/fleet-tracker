import type { Tracker } from '@tracker/types/trackers';
import { useAccess } from '@/features/auth';

/**
 * Gives the only depots the person may change, for a tracker in another one. A tracker is in
 * the depot of its vehicle, and everyone may change one that is on no vehicle.
 */
export function useTrackerLock(): (tracker: Tracker) => string | undefined {
  const { lockedTo } = useAccess();
  return ({ vehicle, depotId }) => (vehicle ? lockedTo(depotId) : undefined);
}
