import { lazyRouteComponent } from '@tanstack/react-router';

export { DriverFormSkeleton, DriverListSkeleton } from './components/Skeletons';
export { validateListSearch } from './lib/search';

/** These load on their own, because most visits never need them. */
const pages = () => import('./pages');

export const DriversPage = lazyRouteComponent(pages, 'DriversPage');
export const AddDriverPage = lazyRouteComponent(pages, 'AddDriverPage');
export const EditDriverPage = lazyRouteComponent(pages, 'EditDriverPage');
