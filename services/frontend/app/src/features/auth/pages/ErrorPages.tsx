import type { ErrorComponentProps } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/AuthLayout';
import { ProblemMessage } from '../components/Message';
import { requestProblem } from '../lib/problems';
import { SIGN_IN_STOPS } from '../lib/stops';

export function FailedPage({ error }: ErrorComponentProps) {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout
      title={t('failed.title')}
      intro={t('failed.intro')}
      route={{ stops: SIGN_IN_STOPS, at: 2, tone: 'danger', note: t('failed.note') }}
    >
      <ProblemMessage problem={requestProblem(error instanceof Error ? error : new Error())} />
      <Button onClick={() => location.reload()}>{t('failed.retry')}</Button>
    </AuthLayout>
  );
}

export function NotFoundPage() {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout
      title={t('notFound.title')}
      intro={t('notFound.intro')}
      route={{ stops: SIGN_IN_STOPS, at: 0, tone: 'danger', note: t('notFound.note') }}
    >
      <Button asChild>
        <a href="/">{t('notFound.home')}</a>
      </Button>
    </AuthLayout>
  );
}
