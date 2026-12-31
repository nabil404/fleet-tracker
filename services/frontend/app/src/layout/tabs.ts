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

/** `live` tabs show data that updates by itself, so their header has the live pill. */
export const mainTabs = [
  { to: '/', label: 'Dashboard', icon: HouseIcon, live: true },
  { to: '/inbox', label: 'Inbox', icon: MailOpenIcon },
  { to: '/messages', label: 'Messages', icon: MessageSquareTextIcon },
  { to: '/transit', label: 'Transit', icon: BusFrontIcon },
  { to: '/fleet-health', label: 'Fleet Health', icon: ActivityIcon },
  { to: '/reports', label: 'Reports', icon: ChartPieIcon },
  { to: '/ai-assistant', label: 'AI Assistant', icon: SparklesIcon },
] as const;

export const endTabs = [
  { to: '/help', label: 'Help', icon: CircleQuestionMarkIcon },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
] as const;

/** The tab at a route's `fullPath`. */
export const tabAt = (path: string | undefined): { label: string; live?: boolean } | undefined =>
  [...mainTabs, ...endTabs].find((tab) => tab.to === path);
