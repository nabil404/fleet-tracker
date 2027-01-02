import { lazyRouteComponent } from '@tanstack/react-router';

export { UserFormSkeleton, UserListSkeleton } from './components/Skeletons';
export { validateListSearch } from './lib/search';

/** These load on their own, because most visits never need them. */
const pages = () => import('./pages');

export const UsersPage = lazyRouteComponent(pages, 'UsersPage');
export const InviteUserPage = lazyRouteComponent(pages, 'InviteUserPage');
export const EditUserPage = lazyRouteComponent(pages, 'EditUserPage');
export const TransferPage = lazyRouteComponent(pages, 'TransferPage');
