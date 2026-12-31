import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/auth-layout';
import { RESET_STOPS } from '../stops';

export function PasswordUpdatedPage() {
  return (
    <AuthLayout
      title="Password Updated"
      intro="Your new password is ready to use. Every other device has been signed out."
      footer="Was this not you? Tell your fleet admin."
      route={{ stops: RESET_STOPS, at: 3, tone: 'success', note: 'Ready' }}
    >
      <Button asChild>
        <Link to="/sign-in">Sign In</Link>
      </Button>
    </AuthLayout>
  );
}
