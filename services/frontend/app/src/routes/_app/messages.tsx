import { createFileRoute } from '@tanstack/react-router';
import { EmptyTab } from '@/features/layout';

export const Route = createFileRoute('/_app/messages')({ component: EmptyTab });
