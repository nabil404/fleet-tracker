import { Link, Outlet, useLocation } from '@tanstack/react-router';
import {
  LockIcon,
  MonitorIcon,
  SlidersHorizontalIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Breadcrumb } from '@/components/breadcrumb';
import { Panel } from '@/components/panel';

const TABS = [
  { to: '/settings', label: 'tabs.profile', icon: UserIcon },
  { to: '/settings/security', label: 'tabs.security', icon: LockIcon },
  { to: '/settings/preferences', label: 'tabs.preferences', icon: SlidersHorizontalIcon },
  { to: '/settings/devices', label: 'tabs.devices', icon: MonitorIcon },
] as const satisfies readonly { to: string; label: string; icon: LucideIcon }[];

/** The tabs are at the side, or above the page on a phone. Each has its own address. */
export function SettingsLayout() {
  const { t } = useTranslation('settings');
  const path = useLocation({ select: ({ pathname }) => pathname.replace(/\/$/, '') });
  const here = TABS.find(({ to }) => to === path) ?? TABS[0];
  return (
    <div className="flex flex-col wide:gap-3">
      <div className="bg-card pb-2 wide:bg-transparent wide:pb-0">
        <Breadcrumb
          to={here === TABS[0] ? undefined : '/settings'}
          name={t('title')}
          here={t(here.label)}
        />
      </div>
      <Panel
        aria-label={t('title')}
        className="m-3 overflow-hidden wide:m-0 wide:grid wide:min-h-110 wide:grid-cols-[220px_minmax(0,1fr)]"
      >
        <nav
          aria-label={t('title')}
          className="flex overflow-x-auto border-b [scrollbar-width:none] wide:flex-col wide:border-r wide:border-b-0"
        >
          {TABS.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: true }}
              className="group ui-label relative flex h-12 flex-[1_0_auto] items-center justify-center gap-3 px-2 whitespace-nowrap text-muted-foreground -outline-offset-2 outline-ring before:absolute before:inset-x-0 before:bottom-0 before:hidden before:h-0.75 before:bg-brand hover:bg-accent hover:text-foreground focus-visible:outline-2 aria-[current=page]:bg-tab-selected aria-[current=page]:text-foreground aria-[current=page]:before:block wide:flex-none wide:justify-start wide:px-5 wide:before:inset-y-0 wide:before:right-auto wide:before:h-auto wide:before:w-0.75"
            >
              <Icon
                aria-hidden
                className="hidden size-5 shrink-0 group-aria-[current=page]:text-(--link) wide:block"
                strokeWidth={1.75}
              />
              {t(label)}
            </Link>
          ))}
        </nav>
        <div className="@container min-w-0">
          <Outlet />
        </div>
      </Panel>
    </div>
  );
}
