import { lazyRouteComponent } from '@tanstack/react-router';

export { validateListSearch } from './lib/search';

const pages = () => import('./pages');

export const VehiclesPage = lazyRouteComponent(pages, 'VehiclesPage');
export const AddVehiclePage = lazyRouteComponent(pages, 'AddVehiclePage');
export const EditVehiclePage = lazyRouteComponent(pages, 'EditVehiclePage');
