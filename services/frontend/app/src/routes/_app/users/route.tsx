import { createFileRoute } from '@tanstack/react-router';
import { ListLayout } from '@/components/list/list-layout';
import { requireAccess } from '@/features/auth';
import { validateListSearch } from '@/features/users';

/** The list keeps its place in the address while a form is open. */
export const Route = createFileRoute('/_app/users')({
  validateSearch: validateListSearch,
  loader: requireAccess('view', 'users'),
  component: ListLayout,
});
