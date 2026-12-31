import { createFileRoute } from '@tanstack/react-router';
import { managersOnly } from '@/features/auth';
import { EditDepotPage } from '@/features/depots';

export const Route = createFileRoute('/_app/depots/$depotId/edit')({
  loader: managersOnly,
  component: EditDepotPage,
});
