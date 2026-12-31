import {
  ActivityIcon,
  BusFrontIcon,
  ChartPieIcon,
  CircleQuestionMarkIcon,
  HouseIcon,
  MailOpenIcon,
  MessageSquareTextIcon,
  SatelliteDishIcon,
  SettingsIcon,
  SparklesIcon,
  SteeringWheelIcon,
  TruckIcon,
  WarehouseIcon,
  type LucideIcon,
} from 'lucide-react';
import type { CompanyRole } from '@tracker/types/company';
import { managers } from '@/features/auth';

type TabOptions = {
  icon: LucideIcon;
  /** Shows data that updates by itself, so the header has the live pill. */
  live?: boolean;
  /** Who has the tab. Everyone, when it is left out. */
  roles?: readonly CompanyRole[];
  /** The page draws the toolbar, and its own space around the content on a phone. */
  ownToolbar?: boolean;
};

/** `label` is a key in layout.json. */
export const mainTabs = [
  { to: '/', label: 'tabs.dashboard', icon: HouseIcon, live: true },
  { to: '/vehicles', label: 'tabs.vehicles', icon: TruckIcon, ownToolbar: true },
  {
    to: '/drivers',
    label: 'tabs.drivers',
    icon: SteeringWheelIcon,
    roles: managers,
    ownToolbar: true,
  },
  {
    to: '/trackers',
    label: 'tabs.trackers',
    icon: SatelliteDishIcon,
    roles: managers,
    ownToolbar: true,
  },
  { to: '/depots', label: 'tabs.depots', icon: WarehouseIcon, ownToolbar: true },
  { to: '/inbox', label: 'tabs.inbox', icon: MailOpenIcon },
  { to: '/messages', label: 'tabs.messages', icon: MessageSquareTextIcon },
  { to: '/transit', label: 'tabs.transit', icon: BusFrontIcon },
  { to: '/fleet-health', label: 'tabs.fleetHealth', icon: ActivityIcon },
  { to: '/reports', label: 'tabs.reports', icon: ChartPieIcon },
  { to: '/ai-assistant', label: 'tabs.aiAssistant', icon: SparklesIcon },
] as const satisfies readonly (TabOptions & { to: string; label: string })[];

export const endTabs = [
  { to: '/help', label: 'tabs.help', icon: CircleQuestionMarkIcon },
  { to: '/settings', label: 'tabs.settings', icon: SettingsIcon },
] as const satisfies readonly (TabOptions & { to: string; label: string })[];

export type Tab = TabOptions & Pick<(typeof mainTabs | typeof endTabs)[number], 'to' | 'label'>;

/** The tab at a route's `fullPath`, which can be a page below the tab. */
export const tabAt = (path = ''): Tab | undefined =>
  [...mainTabs, ...endTabs].find(
    ({ to }) => to === path || (to !== '/' && path.startsWith(`${to}/`)),
  );
