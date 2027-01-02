import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { EmptyPanel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { problemText } from '@/lib/fleet-problems';
import { formatDate } from '@/lib/format';
import { PasswordForm } from '../components/PasswordForm';
import { SettingsRow } from '../components/SettingsRow';
import { TwoStep } from '../components/TwoStep';
import { securityQuery } from '../queries';

export function SecurityPage() {
  const { t } = useTranslation(['settings', 'common']);
  const { data: security, error } = useQuery(securityQuery);
  const [changing, setChanging] = useState(false);
  return (
    <>
      <PanelHead title={t('security.title')} />
      {security ? (
        <>
          <SettingsRow
            title={t('security.password')}
            note={
              security.passwordChangedAt
                ? t('security.changed', { date: formatDate(new Date(security.passwordChangedAt)) })
                : undefined
            }
          >
            {!changing && (
              <Button variant="secondary" size="sm" onClick={() => setChanging(true)}>
                {t('security.change')}
              </Button>
            )}
          </SettingsRow>
          {changing && <PasswordForm onClose={() => setChanging(false)} />}
          <TwoStep on={security.twoStepOn} />
        </>
      ) : (
        <EmptyPanel text={error ? problemText(error) : t('common:loading')} />
      )}
    </>
  );
}
