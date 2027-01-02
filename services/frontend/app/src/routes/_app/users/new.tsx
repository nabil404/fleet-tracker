import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { InviteUserPage, UserFormSkeleton } from '@/features/users';

export const Route = createFileRoute('/_app/users/new')({
  loader: requireAccess('edit', 'users'),
  component: InviteUserPage,
  pendingComponent: UserFormSkeleton,
});
