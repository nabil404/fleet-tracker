import { createFileRoute } from '@tanstack/react-router';
import { VehicleListSkeleton, VehiclesPage } from '@/features/vehicles';

export const Route = createFileRoute('/_app/vehicles/')({
  component: VehiclesPage,
  pendingComponent: VehicleListSkeleton,
});
