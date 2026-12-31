import { createFileRoute } from '@tanstack/react-router';
import { EditDriverPage } from '@/features/drivers';

export const Route = createFileRoute('/_app/drivers/$driverId/edit')({ component: EditDriverPage });
