import { createFileRoute } from '@tanstack/react-router';
import { EmptyTab } from '@/features/layout';

export const Route = createFileRoute('/_app/ai-assistant')({ component: EmptyTab });
