import { lazyRouteComponent } from '@tanstack/react-router';

export { SettingsSkeleton } from './components/SettingsSkeleton';

/** These load on their own, because most visits never need them. */
const pages = () => import('./pages');

export const SettingsLayout = lazyRouteComponent(pages, 'SettingsLayout');
export const ProfilePage = lazyRouteComponent(pages, 'ProfilePage');
export const SecurityPage = lazyRouteComponent(pages, 'SecurityPage');
export const PreferencesPage = lazyRouteComponent(pages, 'PreferencesPage');
export const DevicesPage = lazyRouteComponent(pages, 'DevicesPage');
