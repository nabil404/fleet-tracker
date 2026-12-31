import { lazyRouteComponent } from '@tanstack/react-router';

export { validateListSearch } from './lib/search';

/** These load on their own, because viewers never need them. */
const pages = () => import('./pages');

export const DriversPage = lazyRouteComponent(pages, 'DriversPage');
export const AddDriverPage = lazyRouteComponent(pages, 'AddDriverPage');
export const EditDriverPage = lazyRouteComponent(pages, 'EditDriverPage');
