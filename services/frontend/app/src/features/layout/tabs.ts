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

type TabList = readonly (TabOptions & { to: string; label: string })[];

/** The menu's groups, top to bottom. Each `label` is a key in layout.json. */
export const tabGroups = [
  {
    label: null,
    tabs: [{ to: '/', label: 'tabs.dashboard', icon: HouseIcon, live: true }],
  },
  {
    label: 'groups.operations',
    tabs: [{ to: '/transit', label: 'tabs.transit', icon: BusFrontIcon }],
  },
  {
    label: 'groups.fleet',
    tabs: [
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
      { to: '/fleet-health', label: 'tabs.fleetHealth', icon: ActivityIcon },
    ],
  },
  {
    label: 'groups.communication',
    tabs: [
      { to: '/inbox', label: 'tabs.inbox', icon: MailOpenIcon },
      { to: '/messages', label: 'tabs.messages', icon: MessageSquareTextIcon },
    ],
  },
  {
    label: 'groups.insights',
    tabs: [
      { to: '/reports', label: 'tabs.reports', icon: ChartPieIcon },
      { to: '/ai-assistant', label: 'tabs.aiAssistant', icon: SparklesIcon },
    ],
  },
] as const satisfies readonly { label: string | null; tabs: TabList }[];

export const endTabs = [
  { to: '/help', label: 'tabs.help', icon: CircleQuestionMarkIcon },
  { to: '/settings', label: 'tabs.settings', icon: SettingsIcon },
] as const satisfies TabList;

type AnyTab = (typeof tabGroups)[number]['tabs'][number] | (typeof endTabs)[number];
export type Tab = TabOptions & Pick<AnyTab, 'to' | 'label'>;

const allTabs: readonly Tab[] = [...tabGroups.flatMap<Tab>(({ tabs }) => tabs), ...endTabs];

/** The tab at a route's `fullPath`, which can be a page below the tab. */
export const tabAt = (path = ''): Tab | undefined =>
  allTabs.find(({ to }) => to === path || (to !== '/' && path.startsWith(`${to}/`)));
