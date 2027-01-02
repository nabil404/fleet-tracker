import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { TransferPage, UserFormSkeleton } from '@/features/users';

/** Only the owner may change the admins, and so who the owner is. */
export const Route = createFileRoute('/_app/users/transfer')({
  loader: requireAccess('edit', 'admins'),
  component: TransferPage,
  pendingComponent: UserFormSkeleton,
});
