import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { TrackerSetupPage, TrackerSetupSkeleton, validateSetupSearch } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/$trackerId/setup')({
  validateSearch: validateSetupSearch,
  loader: requireAccess('edit', 'fleet'),
  component: TrackerSetupPage,
  pendingComponent: TrackerSetupSkeleton,
});
