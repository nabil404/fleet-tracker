import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { EditTrackerPage, TrackerFormSkeleton } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/$trackerId/edit')({
  loader: requireAccess('edit', 'fleet'),
  component: EditTrackerPage,
  pendingComponent: TrackerFormSkeleton,
});
