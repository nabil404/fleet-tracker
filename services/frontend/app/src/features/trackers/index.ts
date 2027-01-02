import { lazyRouteComponent } from '@tanstack/react-router';

export { TrackerFormSkeleton, TrackerListSkeleton, TrackerSetupSkeleton } from './components/Skeletons';
export { validateListSearch, validateNewSearch, validateSetupSearch } from './lib/search';

/** These load on their own. Most visits never need them, and they bring the QR code library. */
const pages = () => import('./pages');

export const TrackersPage = lazyRouteComponent(pages, 'TrackersPage');
export const AddTrackerPage = lazyRouteComponent(pages, 'AddTrackerPage');
export const TrackerSetupPage = lazyRouteComponent(pages, 'TrackerSetupPage');
export const EditTrackerPage = lazyRouteComponent(pages, 'EditTrackerPage');
