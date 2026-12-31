import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/AuthLayout';
import { RESET_STOPS } from '../lib/stops';

export function PasswordUpdatedPage() {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout
      title={t('passwordUpdated.title')}
      intro={t('passwordUpdated.intro')}
      footer={t('tellAdmin')}
      route={{ stops: RESET_STOPS, at: 3, tone: 'success', note: t('passwordUpdated.note') }}
    >
      <Button asChild>
        <Link to="/sign-in">{t('passwordUpdated.signIn')}</Link>
      </Button>
    </AuthLayout>
  );
}
