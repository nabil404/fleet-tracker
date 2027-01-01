import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { AddVehiclePage } from '@/features/vehicles';

export const Route = createFileRoute('/_app/vehicles/new')({
  loader: requireAccess('edit', 'fleet'),
  component: AddVehiclePage,
});
