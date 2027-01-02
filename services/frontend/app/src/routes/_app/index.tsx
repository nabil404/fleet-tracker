import { createFileRoute } from '@tanstack/react-router';
import { DashboardPage, DashboardSkeleton } from '@/features/fleet';

export const Route = createFileRoute('/_app/')({
  component: DashboardPage,
  pendingComponent: DashboardSkeleton,
});
