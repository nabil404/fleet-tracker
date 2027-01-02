import { createFileRoute } from '@tanstack/react-router';
import { UserListSkeleton, UsersPage } from '@/features/users';

export const Route = createFileRoute('/_app/users/')({
  component: UsersPage,
  pendingComponent: UserListSkeleton,
});
