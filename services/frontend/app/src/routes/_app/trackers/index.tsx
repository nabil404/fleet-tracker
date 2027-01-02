import { createFileRoute } from '@tanstack/react-router';
import { TrackerListSkeleton, TrackersPage } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/')({
  component: TrackersPage,
  pendingComponent: TrackerListSkeleton,
});
