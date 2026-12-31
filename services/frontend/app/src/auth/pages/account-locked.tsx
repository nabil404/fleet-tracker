import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/auth-layout';
import { SIGN_IN_STOPS } from '../stops';

const route = getRouteApi('/account-locked');

export function AccountLockedPage() {
  const { minutes } = route.useLoaderData();
  return (
    <AuthLayout
      title="Account Locked"
      intro={`Too many wrong tries. Reset your password now, or wait ${
        minutes === 1 ? '1 minute' : `${minutes} minutes`
      } and try again.`}
      footer="Was this not you? Tell your fleet admin."
      route={{ stops: SIGN_IN_STOPS, at: 0, tone: 'danger', note: `Locked for ${minutes} min` }}
    >
      <div className="flex flex-col gap-3">
        <Button asChild>
          <Link to="/forgot-password">Reset Password</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to="/sign-in">Back to Sign In</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
