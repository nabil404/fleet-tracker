import { createFileRoute } from '@tanstack/react-router';
import { AddDriverPage } from '@/features/drivers';

export const Route = createFileRoute('/_app/drivers/new')({ component: AddDriverPage });
