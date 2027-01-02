import { useEffect, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/AuthLayout';
import { ProblemMessage } from '../components/Message';
import { requestProblem } from '../lib/problems';
import { useResendResetLink } from '../queries';
import { RESET_STOPS } from '../lib/stops';

const WAIT_S = 30;
const route = getRouteApi('/(auth)/check-email');

export function CheckEmailPage() {
  const { t } = useTranslation('auth');
  const { email } = route.useLoaderData();
  const [wait, setWait] = useState(0);
  const resend = useResendResetLink();
  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  return (
    <AuthLayout
      title={t('checkEmail.title')}
      intro={
        <Trans
          t={t}
          i18nKey="checkEmail.intro"
          components={{ email: <span className="text-foreground">{email}</span> }}
        />
      }
      footer={
        <Link to="/sign-in" className="text-link">
          {t('backToSignIn')}
        </Link>
      }
      route={{ stops: RESET_STOPS, at: 1 }}
    >
      <ProblemMessage problem={requestProblem(resend.error)} />
      <div className="flex flex-col gap-3">
        <Button asChild>
          <a href="mailto:">{t('checkEmail.openApp')}</a>
        </Button>
        <Button
          variant="secondary"
          disabled={wait > 0}
          busy={resend.isPending}
          onClick={() => resend.mutate(email, { onSuccess: () => setWait(WAIT_S) })}
        >
          {wait > 0
            ? t('checkEmail.wait', { seconds: wait })
            : t(resend.isPending ? 'busy.sending' : 'checkEmail.resend')}
        </Button>
      </div>
      <p className="body text-muted-foreground">
        <Trans
          t={t}
          i18nKey="checkEmail.help"
          components={{ retry: <Link to="/forgot-password" className="text-link" /> }}
        />
      </p>
    </AuthLayout>
  );
}
