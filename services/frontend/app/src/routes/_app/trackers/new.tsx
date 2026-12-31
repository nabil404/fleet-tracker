import { createFileRoute } from '@tanstack/react-router';
import { AddTrackerPage, validateNewSearch } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/new')({
  validateSearch: validateNewSearch,
  component: AddTrackerPage,
});
