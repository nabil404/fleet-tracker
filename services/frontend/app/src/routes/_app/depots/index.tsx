import { createFileRoute } from '@tanstack/react-router';
import { DepotListSkeleton, DepotsPage } from '@/features/depots';

export const Route = createFileRoute('/_app/depots/')({
  component: DepotsPage,
  pendingComponent: DepotListSkeleton,
});
