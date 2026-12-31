import { createFileRoute } from '@tanstack/react-router';
import { ListLayout } from '@/components/list/list-layout';
import { validateListSearch } from '@/features/vehicles';

/** The list keeps its place in the address while a form is open. Viewers see it too. */
export const Route = createFileRoute('/_app/vehicles')({
  validateSearch: validateListSearch,
  component: ListLayout,
});
