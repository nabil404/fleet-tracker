import { createFileRoute } from '@tanstack/react-router';
import { validateListSearch } from '@/features/vehicles';

/** The list keeps its place in the address while a form is open. Viewers see it too. */
export const Route = createFileRoute('/_app/vehicles')({
  validateSearch: validateListSearch,
});
