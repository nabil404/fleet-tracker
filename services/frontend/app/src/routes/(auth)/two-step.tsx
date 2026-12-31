import { createFileRoute } from '@tanstack/react-router';
import { guestsOnly, TwoStepPage, withRedirect } from '@/features/auth';

export const Route = createFileRoute('/(auth)/two-step')({
  validateSearch: withRedirect,
  beforeLoad: guestsOnly,
  component: TwoStepPage,
});
