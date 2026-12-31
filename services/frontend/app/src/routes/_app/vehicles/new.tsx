import { createFileRoute } from '@tanstack/react-router';
import { managersOnly } from '@/features/auth';
import { AddVehiclePage } from '@/features/vehicles';

export const Route = createFileRoute('/_app/vehicles/new')({
  loader: managersOnly,
  component: AddVehiclePage,
});
