import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { TrackerSetup } from '@tracker/types/trackers';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { PartSkeleton } from '@/components/page-skeleton';
import { EmptyPanel, Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { problemText } from '@/lib/fleet-problems';
import { showFailed } from '@/lib/toast';
import { setupQuery } from '../queries';

const GUIDE = ['phone', 'install', 'scan', 'track'] as const;

/** Step 2: what to do on the phone. */
export function SetupGuide({ id }: { id: string }) {
  const { t } = useTranslation('trackers');
  const { data: setup, error } = useQuery(setupQuery(id));
  return (
    <Panel aria-label={t('steps.app.title')}>
      <PanelHead title={t('guide.title')} note={t('guide.intro')} />
      {error && !setup ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <ol className="flex flex-col gap-6 p-4 pt-1 wide:px-5 wide:pb-5">
          {GUIDE.map((step, index) => (
            <li key={step} className="flex items-start gap-3">
              <span className="ui-label grid size-7 shrink-0 place-items-center rounded-full border border-input">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="row-title">{t(`guide.${step}.title`)}</div>
                <p className="body text-muted-foreground">{t(`guide.${step}.text`)}</p>
                {step === 'scan' &&
                  (setup ? (
                    <SetupCode setup={setup} />
                  ) : (
                    <PartSkeleton className="mt-3">
                      <Skeleton className="size-60 rounded-lg" />
                    </PartSkeleton>
                  ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function SetupCode({ setup }: { setup: TrackerSetup }) {
  const { t } = useTranslation('trackers');
  const [byHand, setByHand] = useState(false);
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-5">
        {/* Black on white in both themes, because many scanners cannot read the reverse. */}
        <QRCodeSVG
          value={setup.link}
          title={t('guide.code')}
          size={240}
          level="M"
          marginSize={4}
          className="shrink-0 rounded-lg border"
        />
        <div className="flex min-w-0 flex-[1_1_200px] flex-col items-start gap-3">
          <p className="body">{t('guide.codeWarning')}</p>
          <Button variant="secondary" aria-expanded={byHand} onClick={() => setByHand(!byHand)}>
            {t(byHand ? 'guide.hideValues' : 'guide.byHand')}
          </Button>
        </div>
      </div>
      {byHand && <SetupValues setup={setup} />}
    </>
  );
}

function SetupValues({ setup }: { setup: TrackerSetup }) {
  const { t } = useTranslation('trackers');
  const [copied, setCopied] = useState('');
  const values = [
    { key: 'number', value: setup.number },
    { key: 'serverUrl', value: setup.serverUrl },
    { key: 'accuracy', value: t('guide.highest') },
    { key: 'interval', value: String(setup.intervalSeconds) },
    { key: 'heartbeat', value: String(setup.heartbeatSeconds) },
  ] as const;

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
    } catch {
      showFailed(t('guide.copyFailed'));
    }
  };

  return (
    <dl className="mt-3 flex flex-col gap-2">
      {values.map(({ key, value }) => {
        const name = t(`guide.values.${key}`);
        return (
          <div key={key} className="flex items-center gap-3 rounded-lg bg-secondary py-2 pr-2 pl-3">
            <div className="min-w-0 flex-1">
              <dt className="caption text-muted-foreground">{name}</dt>
              <dd className="data body font-medium wrap-anywhere">{value}</dd>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="h-11 wide:h-8"
              aria-label={copied === key ? undefined : t('guide.copyValue', { name })}
              onClick={() => void copy(key, value)}
            >
              {t(copied === key ? 'guide.copied' : 'guide.copy')}
            </Button>
          </div>
        );
      })}
    </dl>
  );
}
