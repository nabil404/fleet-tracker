import { createFileRoute, redirect } from '@tanstack/react-router';
import { AccountLockedPage, guestsOnly, recall } from '@/features/auth';

const LOCK_MIN = 15;

export const Route = createFileRoute('/(auth)/account-locked')({
  beforeLoad: guestsOnly,
  loader: () => {
    const left = Math.ceil(((recall('lockedUntil') ?? 0) - Date.now()) / 60_000);
    if (left <= 0) throw redirect({ to: '/sign-in' });
    return { minutes: Math.min(left, LOCK_MIN) };
  },
  component: AccountLockedPage,
});
