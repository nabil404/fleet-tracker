import { useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { cn } from 'cn';
import { meQuery } from '@/auth/auth-api';
import { useActivity } from '@/auth/use-activity';
import { useSignOut } from '@/auth/use-sign-out';
import { ThemeButton } from '@/components/theme-button';
import { Button } from '@/components/ui/button';
import { RealtimeMap } from '@/realtime/RealtimeMap';
import { useRealtimeVehicles, type RealtimeStatus } from '@/realtime/use-realtime-vehicles';

const REALTIME_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/realtime`;

const statuses: Record<RealtimeStatus, { text: string; dot: string }> = {
  connecting: { text: 'Connecting…', dot: 'bg-muted-foreground' },
  live: { text: 'Live', dot: 'bg-success' },
  reconnecting: { text: 'Connection lost. Reconnecting…', dot: 'bg-danger' },
  refused: { text: 'Not connected. Reload the page.', dot: 'bg-danger' },
};
const route = getRouteApi('/');

export function MapPage() {
  const { company } = route.useLoaderData();
  const { vehicles, status } = useRealtimeVehicles(REALTIME_URL);
  const signOut = useSignOut();
  const queryClient = useQueryClient();
  const router = useRouter();
  // The route asks again who is signed in, and picks the screen that fits.
  const checkAccess = useCallback(() => {
    queryClient.removeQueries(meQuery);
    void router.invalidate();
  }, [queryClient, router]);

  useActivity(checkAccess);
  useEffect(() => {
    if (status === 'refused') checkAccess();
  }, [status, checkAccess]);

  const { text, dot } = statuses[status];
  return (
    <main className="relative h-dvh">
      <title>{`Live map · ${company.name}`}</title>
      <RealtimeMap vehicles={vehicles} />
      <section className="absolute top-3 left-3 flex max-w-[min(320px,calc(100%-72px))] flex-col gap-3 rounded-lg border bg-card p-4">
        <div>
          <h1 className="row-title wrap-anywhere">{company.name}</h1>
          <div role="status" className="caption text-muted-foreground">
            <span className="flex items-center gap-2">
              <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot)} />
              {text}
            </span>
            {status === 'live' && vehicles.length === 0 && (
              <p>No positions yet. Start tracking on the phone.</p>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <ThemeButton />
          <Button
            size="sm"
            variant="secondary"
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign Out
          </Button>
        </div>
      </section>
    </main>
  );
}
