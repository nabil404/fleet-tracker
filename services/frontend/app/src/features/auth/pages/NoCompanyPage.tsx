import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/AuthLayout';
import { useSignOut } from '../queries';
import { SIGN_IN_STOPS } from '../lib/stops';

/** For a person who was suspended, or removed from their company. The design has no screen for this. */
export function NoCompanyPage() {
  const { t } = useTranslation('auth');
  const signOut = useSignOut();
  return (
    <AuthLayout
      title={t('noCompany.title')}
      intro={t('noCompany.intro')}
      route={{ stops: SIGN_IN_STOPS, at: 2, tone: 'danger', note: t('noCompany.note') }}
    >
      <Button variant="secondary" onClick={() => signOut.mutate()}>
        {t('noCompany.signOut')}
      </Button>
    </AuthLayout>
  );
}
