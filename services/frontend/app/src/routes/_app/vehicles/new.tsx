import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { AddVehiclePage, VehicleFormSkeleton } from '@/features/vehicles';

export const Route = createFileRoute('/_app/vehicles/new')({
  loader: requireAccess('edit', 'fleet'),
  component: AddVehiclePage,
  pendingComponent: VehicleFormSkeleton,
});
