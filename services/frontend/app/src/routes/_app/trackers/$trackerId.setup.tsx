import { createFileRoute } from '@tanstack/react-router';
import { TrackerSetupPage, validateSetupSearch } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/$trackerId/setup')({
  validateSearch: validateSetupSearch,
  component: TrackerSetupPage,
});
