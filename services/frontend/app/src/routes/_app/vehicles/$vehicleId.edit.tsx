import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { EditVehiclePage, VehicleFormSkeleton } from '@/features/vehicles';

export const Route = createFileRoute('/_app/vehicles/$vehicleId/edit')({
  loader: requireAccess('edit', 'fleet'),
  component: EditVehiclePage,
  pendingComponent: VehicleFormSkeleton,
});
