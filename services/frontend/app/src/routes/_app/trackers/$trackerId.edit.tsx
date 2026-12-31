import { createFileRoute } from '@tanstack/react-router';
import { EditTrackerPage } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/$trackerId/edit')({
  component: EditTrackerPage,
});
