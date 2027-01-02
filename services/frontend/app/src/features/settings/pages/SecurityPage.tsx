import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PartSkeleton } from '@/components/page-skeleton';
import { EmptyPanel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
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
      ) : error ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <PartSkeleton>
          {[70, 110].map((width) => (
            <div
              key={width}
              className="flex min-h-16.25 items-center justify-between gap-3 border-t border-divider px-4 py-3 wide:px-5"
            >
              <div className="flex min-w-0 flex-col gap-2">
                <Skeleton style={{ width }} />
                <Skeleton className="w-40" />
              </div>
              <Skeleton className="h-8 w-20" />
            </div>
          ))}
        </PartSkeleton>
      )}
    </>
  );
}
