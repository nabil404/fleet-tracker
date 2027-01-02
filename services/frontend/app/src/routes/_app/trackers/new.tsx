import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { AddTrackerPage, TrackerSetupSkeleton, validateNewSearch } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/new')({
  validateSearch: validateNewSearch,
  loader: requireAccess('edit', 'fleet'),
  component: AddTrackerPage,
  pendingComponent: TrackerSetupSkeleton,
});
