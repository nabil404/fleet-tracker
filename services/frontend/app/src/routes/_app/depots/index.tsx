import { createFileRoute } from '@tanstack/react-router';
import { DepotsPage } from '@/features/depots';

export const Route = createFileRoute('/_app/depots/')({ component: DepotsPage });
