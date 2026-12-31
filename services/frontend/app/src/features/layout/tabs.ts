import {
  ActivityIcon,
  BusFrontIcon,
  ChartPieIcon,
  CircleQuestionMarkIcon,
  HouseIcon,
  MailOpenIcon,
  MessageSquareTextIcon,
  SettingsIcon,
  SparklesIcon,
} from 'lucide-react';

/**
 * `label` is a key in layout.json. `live` tabs show data that updates by itself, so their
 * header has the live pill.
 */
export const mainTabs = [
  { to: '/', label: 'tabs.dashboard', icon: HouseIcon, live: true },
  { to: '/inbox', label: 'tabs.inbox', icon: MailOpenIcon },
  { to: '/messages', label: 'tabs.messages', icon: MessageSquareTextIcon },
  { to: '/transit', label: 'tabs.transit', icon: BusFrontIcon },
  { to: '/fleet-health', label: 'tabs.fleetHealth', icon: ActivityIcon },
  { to: '/reports', label: 'tabs.reports', icon: ChartPieIcon },
  { to: '/ai-assistant', label: 'tabs.aiAssistant', icon: SparklesIcon },
] as const;

export const endTabs = [
  { to: '/help', label: 'tabs.help', icon: CircleQuestionMarkIcon },
  { to: '/settings', label: 'tabs.settings', icon: SettingsIcon },
] as const;

type Tab = (typeof mainTabs | typeof endTabs)[number];

/** The tab at a route's `fullPath`. */
export const tabAt = (
  path: string | undefined,
): { label: Tab['label']; live?: boolean } | undefined =>
  [...mainTabs, ...endTabs].find((tab) => tab.to === path);
