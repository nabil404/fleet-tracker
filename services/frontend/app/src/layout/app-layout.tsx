import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Outlet, useChildMatches, useRouter } from '@tanstack/react-router';
import { cn } from 'cn';
import { meQuery } from '@/auth/auth-api';
import { useActivity } from '@/auth/use-activity';
import { LiveFleetContext } from '@/realtime/live-fleet';
import { useRealtimeVehicles } from '@/realtime/use-realtime-vehicles';
import { PageHeader } from './page-header';
import { SideMenu } from './side-menu';
import { tabAt } from './tabs';

const REALTIME_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/realtime`;
const route = getRouteApi('/app');

/** The side menu and page header around every tab, for as long as the session lasts. */
export function AppLayout() {
  const me = route.useLoaderData();
  const tab = useChildMatches({ select: (matches) => tabAt(matches.at(-1)?.fullPath) });
  const title = tab?.label ?? '';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const queryClient = useQueryClient();
  const router = useRouter();
  // The route asks again who is signed in, and picks the screen that fits.
  const checkAccess = useCallback(() => {
    queryClient.removeQueries(meQuery);
    void router.invalidate();
  }, [queryClient, router]);
  useActivity(checkAccess);

  return (
    <LiveFleet onRefused={checkAccess}>
      <title>{`${title} · ${me.company.name}`}</title>
      <div
        className={cn(
          'flex h-dvh flex-col transition-[grid-template-columns] duration-200 motion-reduce:transition-none wide:grid',
          menuOpen
            ? 'wide:grid-cols-[var(--menu-open)_minmax(0,1fr)]'
            : 'wide:grid-cols-[var(--menu-closed)_minmax(0,1fr)]',
        )}
      >
        <SideMenu id={menuId} open={menuOpen} />
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto wide:gap-3 wide:px-5 wide:pt-6 wide:pb-8">
          <PageHeader
            title={title}
            live={tab?.live}
            me={me}
            menuId={menuId}
            menuOpen={menuOpen}
            onToggleMenu={() => setMenuOpen(!menuOpen)}
          />
          {/* The toolbar. No tab has tools yet. */}
          <div className="min-h-20 shrink-0 border-b bg-card wide:min-h-15 wide:rounded-xl wide:border" />
          <div className="flex flex-1 flex-col p-5 wide:p-0">
            <Outlet />
          </div>
        </main>
      </div>
    </LiveFleet>
  );
}

function LiveFleet({ onRefused, children }: { onRefused: () => void; children: ReactNode }) {
  const fleet = useRealtimeVehicles(REALTIME_URL);
  useEffect(() => {
    if (fleet.status === 'refused') onRefused();
  }, [fleet.status, onRefused]);
  return <LiveFleetContext value={fleet}>{children}</LiveFleetContext>;
}
