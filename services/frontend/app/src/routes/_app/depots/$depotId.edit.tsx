import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { DepotFormSkeleton, EditDepotPage } from '@/features/depots';

export const Route = createFileRoute('/_app/depots/$depotId/edit')({
  loader: requireAccess('edit', 'depots'),
  component: EditDepotPage,
  pendingComponent: DepotFormSkeleton,
});
