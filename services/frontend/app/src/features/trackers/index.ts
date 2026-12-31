import { lazyRouteComponent } from '@tanstack/react-router';

export { validateListSearch, validateSetupSearch } from './lib/search';

/** These load on their own. Viewers never need them, and they bring the QR code library. */
const pages = () => import('./pages');

export const TrackersLayout = lazyRouteComponent(pages, 'TrackersLayout');
export const TrackersPage = lazyRouteComponent(pages, 'TrackersPage');
export const AddTrackerPage = lazyRouteComponent(pages, 'AddTrackerPage');
export const TrackerSetupPage = lazyRouteComponent(pages, 'TrackerSetupPage');
export const EditTrackerPage = lazyRouteComponent(pages, 'EditTrackerPage');
