import { createFileRoute } from '@tanstack/react-router';
import { AddTrackerPage } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/new')({ component: AddTrackerPage });
