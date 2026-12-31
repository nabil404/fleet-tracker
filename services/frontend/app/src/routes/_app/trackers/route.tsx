import { createFileRoute } from '@tanstack/react-router';
import { ListLayout } from '@/components/list/list-layout';
import { managersOnly } from '@/features/auth';
import { validateListSearch } from '@/features/trackers';

/** The list keeps its place in the address while a form is open. */
export const Route = createFileRoute('/_app/trackers')({
  validateSearch: validateListSearch,
  loader: managersOnly,
  component: ListLayout,
});
