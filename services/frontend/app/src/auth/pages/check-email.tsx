import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { requestResetLink } from '../auth-api';
import { AuthLayout } from '../components/auth-layout';
import { ProblemMessage } from '../components/message';
import { requestProblem } from '../problems';
import { RESET_STOPS } from '../stops';

const WAIT_S = 30;
const route = getRouteApi('/check-email');

export function CheckEmailPage() {
  const { email } = route.useLoaderData();
  const [wait, setWait] = useState(0);
  const resend = useMutation({
    mutationFn: () => requestResetLink(email),
    onSuccess: () => setWait(WAIT_S),
  });
  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return (
    <AuthLayout
      title="Check Your Email"
      intro={
        <>
          If <span className="text-foreground">{email}</span> has an account, a reset link is on its
          way. It works once, for 30 minutes.
        </>
      }
      footer={
        <Link to="/sign-in" className="text-link">
          Back to sign in
        </Link>
      }
      route={{ stops: RESET_STOPS, at: 1 }}
    >
      <ProblemMessage problem={requestProblem(resend.error)} />
      <div className="flex flex-col gap-3">
        <Button asChild>
          <a href="mailto:">Open Email App</a>
        </Button>
        <Button
          variant="secondary"
          disabled={wait > 0 || resend.isPending}
          onClick={() => resend.mutate()}
        >
          {wait > 0 ? `Link Sent, Wait ${wait} Sec` : 'Send Link Again'}
        </Button>
      </div>
      <p className="body text-muted-foreground">
        Nothing after a few minutes? Check your spam folder or{' '}
        <Link to="/forgot-password" className="text-link">
          try another email
        </Link>
        .
      </p>
    </AuthLayout>
  );
}
