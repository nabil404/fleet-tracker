import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { EditUserPage, UserFormSkeleton } from '@/features/users';

export const Route = createFileRoute('/_app/users/$userId/edit')({
  loader: requireAccess('edit', 'users'),
  component: EditUserPage,
  pendingComponent: UserFormSkeleton,
});
