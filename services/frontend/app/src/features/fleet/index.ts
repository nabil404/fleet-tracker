import { lazyRouteComponent } from '@tanstack/react-router';

export { DashboardSkeleton } from './components/DashboardSkeleton';
export { LiveFleetProvider } from './components/LiveFleetProvider';
export { useLiveFleet } from './hooks/live-fleet';
export type { RealtimeStatus } from './hooks/use-realtime-vehicles';

/** Loads on its own. An ordinary export would put MapLibre in the first download of every page. */
export const DashboardPage = lazyRouteComponent(
  () => import('./pages/DashboardPage'),
  'DashboardPage',
);
