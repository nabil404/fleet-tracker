import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { AddDepotPage } from '@/features/depots';

export const Route = createFileRoute('/_app/depots/new')({
  loader: requireAccess('edit', 'depots'),
  component: AddDepotPage,
});
