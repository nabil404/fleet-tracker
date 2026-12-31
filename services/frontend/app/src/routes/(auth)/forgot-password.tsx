import { createFileRoute } from '@tanstack/react-router';
import { ForgotPasswordPage, guestsOnly } from '@/features/auth';

export const Route = createFileRoute('/(auth)/forgot-password')({
  beforeLoad: guestsOnly,
  component: ForgotPasswordPage,
});
