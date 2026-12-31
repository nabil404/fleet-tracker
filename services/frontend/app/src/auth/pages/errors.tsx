import type { ErrorComponentProps } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/auth-layout';
import { ProblemMessage } from '../components/message';
import { requestProblem } from '../problems';
import { SIGN_IN_STOPS } from '../stops';

export function FailedPage({ error }: ErrorComponentProps) {
  return (
    <AuthLayout
      title="Could Not Open"
      intro="Fleet Tracker did not answer."
      route={{ stops: SIGN_IN_STOPS, at: 2, tone: 'danger', note: 'Not connected' }}
    >
      <ProblemMessage problem={requestProblem(error instanceof Error ? error : new Error())} />
      <Button onClick={() => location.reload()}>Try Again</Button>
    </AuthLayout>
  );
}

export function NotFoundPage() {
  return (
    <AuthLayout
      title="Page Not Found"
      intro="This address does not lead anywhere."
      route={{ stops: SIGN_IN_STOPS, at: 0, tone: 'danger', note: 'Wrong turn' }}
    >
      <Button asChild>
        <a href="/">Open Your Fleet</a>
      </Button>
    </AuthLayout>
  );
}
