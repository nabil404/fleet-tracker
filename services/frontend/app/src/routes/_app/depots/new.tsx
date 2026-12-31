import { createFileRoute } from '@tanstack/react-router';
import { managersOnly } from '@/features/auth';
import { AddDepotPage } from '@/features/depots';

export const Route = createFileRoute('/_app/depots/new')({
  loader: managersOnly,
  component: AddDepotPage,
});
