import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Device } from '@tracker/types/me';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { PartSkeleton } from '@/components/page-skeleton';
import { EmptyPanel } from '@/components/panel';
import { StatusLabel } from '@/components/status-label';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNow } from '@/hooks/use-now';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { formatAgo } from '@/lib/format';
import { showDone } from '@/lib/toast';
import { devicesQuery, useSignOutDevice, useSignOutOthers } from '../queries';

export function DevicesPage() {
  const { t } = useTranslation(['settings', 'common']);
  const { data, error } = useQuery(devicesQuery);
  const signOutOthers = useSignOutOthers();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-4 wide:px-5 wide:py-3">
        <h3 className="panel-title">{t('devices.title')}</h3>
        {data && data.pagination.total > 1 && (
          <Button
            variant="secondary"
            size="sm"
            busy={signOutOthers.isPending}
            onClick={() => setAsking(true)}
          >
            {t('devices.signOutAll')}
          </Button>
        )}
      </div>
      {data ? (
        <ul className="flex flex-col gap-3 px-4 pb-4 wide:px-5 wide:pt-1 wide:pb-5">
          {data.data.map((device) => (
            <DeviceRow key={device.id} device={device} />
          ))}
        </ul>
      ) : error ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <PartSkeleton className="flex flex-col gap-3 px-4 pb-4 wide:px-5 wide:pt-1 wide:pb-5">
          {[150, 130].map((width) => (
            <div
              key={width}
              className="flex min-h-18 items-center justify-between gap-3 rounded-md bg-secondary px-4 py-3"
            >
              <div className="flex min-w-0 flex-col gap-2">
                <Skeleton style={{ width }} />
                <Skeleton className="w-20" />
              </div>
              <Skeleton className="w-20" />
            </div>
          ))}
        </PartSkeleton>
      )}
      <ConfirmPopup
        open={asking}
        title={t('devices.ask.title')}
        text={t('devices.ask.text')}
        yes={t('devices.ask.yes')}
        no={t('common:form.cancel')}
        onYes={() => {
          setAsking(false);
          signOutOthers.mutate(undefined, {
            onSuccess: () => showDone(t('devices.allSignedOut')),
            onError: showProblem,
          });
        }}
        onNo={() => setAsking(false)}
      />
    </>
  );
}

function DeviceRow({ device }: { device: Device }) {
  const { t } = useTranslation(['settings', 'common']);
  const now = useNow();
  const signOut = useSignOutDevice();
  const { browser, system, lastActiveAt, current } = device;
  const name =
    browser && system
      ? t('devices.name', { browser, system })
      : (browser ?? system ?? t('devices.unknown'));
  const ago = formatAgo(new Date(lastActiveAt), now);
  return (
    <li className="flex min-h-18 items-center justify-between gap-3 rounded-md bg-secondary px-4 py-3">
      <div className="min-w-0">
        <h4 className="row-title">{name}</h4>
        <p className="caption text-muted-foreground">
          {current || ago === t('common:ago.now')
            ? t('devices.activeNow')
            : t('devices.active', { ago })}
        </p>
      </div>
      {current ? (
        <StatusLabel tone="success">{t('devices.here')}</StatusLabel>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          className="bg-card"
          aria-label={t('devices.signOutLabel', { name })}
          busy={signOut.isPending}
          onClick={() =>
            signOut.mutate(device, {
              onSuccess: () => showDone(t('devices.signedOut', { name })),
              onError: showProblem,
            })
          }
        >
          {t('devices.signOut')}
        </Button>
      )}
    </li>
  );
}
