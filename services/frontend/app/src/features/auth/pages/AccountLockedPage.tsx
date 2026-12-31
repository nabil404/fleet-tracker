import { getRouteApi, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/AuthLayout';
import { SIGN_IN_STOPS } from '../lib/stops';

const route = getRouteApi('/(auth)/account-locked');

export function AccountLockedPage() {
  const { t } = useTranslation('auth');
  const { minutes } = route.useLoaderData();
  return (
    <AuthLayout
      title={t('accountLocked.title')}
      intro={t('accountLocked.intro', { count: minutes })}
      footer={t('tellAdmin')}
      route={{
        stops: SIGN_IN_STOPS,
        at: 0,
        tone: 'danger',
        note: t('accountLocked.note', { minutes }),
      }}
    >
      <div className="flex flex-col gap-3">
        <Button asChild>
          <Link to="/forgot-password">{t('accountLocked.reset')}</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to="/sign-in">{t('accountLocked.back')}</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
