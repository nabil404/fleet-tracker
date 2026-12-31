import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/auth-layout';
import { SIGN_IN_STOPS } from '../stops';
import { useSignOut } from '../use-sign-out';

/** For a person who was removed from their company. The design has no screen for this. */
export function NoCompanyPage() {
  const signOut = useSignOut();
  return (
    <AuthLayout
      title="No Fleet to Open"
      intro="Your account is not in a company. Ask your fleet admin to invite you."
      route={{ stops: SIGN_IN_STOPS, at: 2, tone: 'danger', note: 'No access' }}
    >
      <Button variant="secondary" onClick={() => signOut.mutate()}>
        Sign Out
      </Button>
    </AuthLayout>
  );
}
