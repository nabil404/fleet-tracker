import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { AddDriverPage } from '@/features/drivers';

export const Route = createFileRoute('/_app/drivers/new')({
  loader: requireAccess('edit', 'fleet'),
  component: AddDriverPage,
});
