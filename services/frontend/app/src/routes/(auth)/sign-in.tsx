import { createFileRoute } from '@tanstack/react-router';
import { guestsOnly, SignInPage, withRedirect } from '@/features/auth';

export const Route = createFileRoute('/(auth)/sign-in')({
  validateSearch: withRedirect,
  beforeLoad: guestsOnly,
  component: SignInPage,
});
