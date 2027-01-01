import { createFileRoute } from '@tanstack/react-router';
import { requireAccess } from '@/features/auth';
import { EmptyTab } from '@/features/layout';

export const Route = createFileRoute('/_app/reports')({
  loader: requireAccess('view', 'reports'),
  component: EmptyTab,
});
