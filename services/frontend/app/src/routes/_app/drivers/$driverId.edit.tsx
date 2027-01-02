import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { DriverFormSkeleton, EditDriverPage } from '@/features/drivers';

export const Route = createFileRoute('/_app/drivers/$driverId/edit')({
  loader: requireAccess('edit', 'fleet'),
  component: EditDriverPage,
  pendingComponent: DriverFormSkeleton,
});
