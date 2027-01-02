import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Tracker } from '@tracker/types/trackers';
import { cn } from 'cn';
import { SatelliteDishIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Facts, Line, Lines, Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { problemText } from '@/lib/fleet-problems';
import { formatAgo } from '@/lib/format';
import { trackerQuery } from '../queries';

const TIPS = ['tracking', 'code', 'permission', 'status'] as const;
const CHECK_EVERY = 3_000;

/** Step 3: waits until the phone has reported once. */
export function FirstSignal({ tracker, onLater }: { tracker: Tracker; onLater: () => void }) {
  const { t } = useTranslation('trackers');
  const [checking, setChecking] = useState(false);
  const { error, refetch } = useQuery({
    ...trackerQuery(tracker.id),
    // A faulty tracker stays faulty, so its status does not tell.
    refetchInterval: ({ state }) => (state.data?.lastSignal ? false : CHECK_EVERY),
  });
  const { number, lastSignal } = tracker;

  const check = async () => {
    setChecking(true);
    await refetch();
    setChecking(false);
  };

  return (
    <>
      <Panel aria-label={t('steps.signal.title')}>
        <div role="status" className="flex flex-col items-center gap-2 px-5 py-8 text-center">
          <span
            className={cn(
              'mb-2 grid size-18 place-items-center rounded-full border-2',
              lastSignal
                ? 'border-success text-success-ink'
                : 'relative border-input text-(--link) after:absolute after:-inset-0.5 after:animate-spin after:rounded-full after:border-2 after:border-transparent after:border-t-primary after:[animation-duration:1.2s] motion-reduce:after:animate-none',
            )}
          >
            <SatelliteDishIcon aria-hidden className="size-8" strokeWidth={1.75} />
          </span>
          <h3 className="panel-title">
            {t(lastSignal ? 'signal.receivedTitle' : 'signal.waitingTitle')}
          </h3>
          <p className="body max-w-105 text-muted-foreground">
            {lastSignal ? t('signal.receivedText', { number }) : t('signal.waitingText')}
          </p>
          {error && <p className="caption text-destructive">{problemText(error)}</p>}
        </div>
        {lastSignal ? (
          <Received signal={lastSignal} />
        ) : (
          <div className="flex justify-center gap-3 px-5 pb-6">
            <Button variant="secondary" busy={checking} onClick={() => void check()}>
              {t('signal.checkAgain')}
            </Button>
            <Button variant="secondary" onClick={onLater}>
              {t('signal.finishLater')}
            </Button>
          </div>
        )}
      </Panel>
      {!lastSignal && (
        <Panel aria-label={t('signal.tipsTitle')}>
          <PanelHead title={t('signal.tipsTitle')} />
          <Lines>
            {TIPS.map((tip) => (
              <Line key={tip}>{t(`signal.tips.${tip}`)}</Line>
            ))}
          </Lines>
        </Panel>
      )}
    </>
  );
}

function Received({ signal }: { signal: NonNullable<Tracker['lastSignal']> }) {
  const { t } = useTranslation('trackers');
  const now = useNow();
  const { at, location, batteryPercent } = signal;
  return (
    <Facts
      facts={[
        {
          name: t('signal.location'),
          value: location ? (
            <span className="data">
              {`${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`}
            </span>
          ) : (
            t('signal.noLocation')
          ),
        },
        { name: t('signal.received'), value: formatAgo(new Date(at), now) },
        {
          name: t('signal.battery'),
          value:
            batteryPercent === null
              ? t('signal.noBattery')
              : t('signal.batteryPercent', { percent: Math.round(batteryPercent) }),
        },
      ]}
    />
  );
}
