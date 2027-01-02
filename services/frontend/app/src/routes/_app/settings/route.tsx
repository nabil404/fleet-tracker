import { createFileRoute } from '@tanstack/react-router';
import { SettingsLayout, SettingsSkeleton } from '@/features/settings';

export const Route = createFileRoute('/_app/settings')({
  component: SettingsLayout,
  pendingComponent: SettingsSkeleton,
});
