import { lazyRouteComponent } from '@tanstack/react-router';

export { validateListSearch } from './lib/search';

/** These load on their own, because they bring MapLibre. */
const pages = () => import('./pages');

export const DepotsPage = lazyRouteComponent(pages, 'DepotsPage');
export const AddDepotPage = lazyRouteComponent(pages, 'AddDepotPage');
export const EditDepotPage = lazyRouteComponent(pages, 'EditDepotPage');
