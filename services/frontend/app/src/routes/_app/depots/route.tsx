import { createFileRoute } from '@tanstack/react-router';
import { ListLayout } from '@/components/list/list-layout';
import { validateListSearch } from '@/features/depots';

/** Every role can see the depots. The forms below have a guard of their own. */
export const Route = createFileRoute('/_app/depots')({
  validateSearch: validateListSearch,
  component: ListLayout,
});
