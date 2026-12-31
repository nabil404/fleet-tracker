import { createFileRoute } from '@tanstack/react-router';
import { managersOnly } from '@/features/auth';
import { EditVehiclePage } from '@/features/vehicles';

export const Route = createFileRoute('/_app/vehicles/$vehicleId/edit')({
  loader: managersOnly,
  component: EditVehiclePage,
});
