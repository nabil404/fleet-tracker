import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { AddDriverPage, DriverFormSkeleton } from '@/features/drivers';

export const Route = createFileRoute('/_app/drivers/new')({
  loader: requireAccess('edit', 'fleet'),
  component: AddDriverPage,
  pendingComponent: DriverFormSkeleton,
});
