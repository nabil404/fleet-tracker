import { createFileRoute } from '@tanstack/react-router';
import { DriverListSkeleton, DriversPage } from '@/features/drivers';

export const Route = createFileRoute('/_app/drivers/')({
  component: DriversPage,
  pendingComponent: DriverListSkeleton,
});
