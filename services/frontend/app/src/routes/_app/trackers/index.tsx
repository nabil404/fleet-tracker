import { createFileRoute } from '@tanstack/react-router';
import { TrackersPage } from '@/features/trackers';

export const Route = createFileRoute('/_app/trackers/')({ component: TrackersPage });
