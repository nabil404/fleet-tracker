import { createFileRoute } from '@tanstack/react-router';
import { DashboardPage } from '@/features/fleet';

export const Route = createFileRoute('/_app/')({ component: DashboardPage });
