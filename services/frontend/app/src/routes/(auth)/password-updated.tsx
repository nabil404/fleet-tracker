import { createFileRoute } from '@tanstack/react-router';
import { guestsOnly, PasswordUpdatedPage } from '@/features/auth';

export const Route = createFileRoute('/(auth)/password-updated')({
  beforeLoad: guestsOnly,
  component: PasswordUpdatedPage,
});
