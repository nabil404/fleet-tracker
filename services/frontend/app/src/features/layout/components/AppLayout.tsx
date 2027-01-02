import { useCallback, useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Outlet, useChildMatches, useRouter } from '@tanstack/react-router';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { meQuery, useActivity } from '@/features/auth';
import { LiveFleetProvider } from '@/features/fleet';
import { tabAt } from '../tabs';
import { PageHeader, PhoneHeader } from './PageHeader';
import { SideMenu } from './SideMenu';

const route = getRouteApi('/_app');

const MENU_KEY = 'side-menu';

/** Whether the side menu is open. The browser remembers it for the next visit. */
function useMenuOpen() {
  const [open, setOpen] = useState(() => localStorage.getItem(MENU_KEY) === 'open');
  const toggle = () => {
    localStorage.setItem(MENU_KEY, open ? 'closed' : 'open');
    setOpen(!open);
  };
  return [open, toggle] as const;
}

/** The side menu and page header around every tab, for as long as the session lasts. */
export function AppLayout() {
  const { t } = useTranslation(['layout', 'common']);
  const me = route.useLoaderData();
  const tab = useChildMatches({ select: (matches) => tabAt(matches.at(-1)?.fullPath) });
  const title = tab ? t(tab.label) : '';
  const [menuOpen, toggleMenu] = useMenuOpen();
  const menuId = useId();
  const queryClient = useQueryClient();
  const router = useRouter();
  // The route asks again who is signed in, and picks the screen that fits.
  const checkAccess = useCallback(async () => {
    queryClient.removeQueries(meQuery);
    await router.invalidate();
  }, [queryClient, router]);
  useActivity(checkAccess);

  return (
    <LiveFleetProvider onRefused={checkAccess}>
      <title>{`${title} · ${me.company.name}`}</title>
      <TooltipProvider delayDuration={300}>
        <div
          className={cn(
            'flex h-dvh flex-col transition-[grid-template-columns] duration-200 motion-reduce:transition-none wide:grid',
            menuOpen
              ? 'wide:grid-cols-[var(--menu-open)_minmax(0,1fr)]'
              : 'wide:grid-cols-[var(--menu-closed)_minmax(0,1fr)]',
          )}
        >
          <SideMenu id={menuId} open={menuOpen} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <PageHeader
              title={title}
              live={tab?.live}
              me={me}
              menuId={menuId}
              menuOpen={menuOpen}
              onToggleMenu={toggleMenu}
            />
            {/* A list's toolbar sets --toolbar-height, so nothing scrolls to a place behind it. */}
            <main className="flex min-h-0 flex-1 scroll-pt-(--toolbar-height) flex-col overflow-y-auto wide:gap-3 wide:px-4 wide:pb-4">
              <PhoneHeader title={title} live={tab?.live} me={me} />
              {!tab?.ownToolbar && (
                <div className="min-h-17 shrink-0 border-b bg-card wide:min-h-13 wide:rounded-xl wide:border" />
              )}
              <div className={cn('flex flex-1 flex-col', !tab?.ownToolbar && 'p-4 wide:p-0')}>
                <Outlet />
              </div>
            </main>
          </div>
        </div>
      </TooltipProvider>
      <Toaster closeLabel={t('common:closeMessage')} />
    </LiveFleetProvider>
  );
}
