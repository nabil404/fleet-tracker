import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusLabel } from '@/components/status-label';
import { Button } from '@/components/ui/button';
import { useDiscard } from '@/hooks/use-discard-check';
import { showDone } from '@/lib/toast';
import { useStartTwoStep, useTurnOffTwoStep, type TwoStepSetup } from '../queries';
import { ConfirmPassword } from './ConfirmPassword';
import { copyText } from '../lib/copy-text';
import { ScanCode } from './ScanCode';
import { SettingsRow, underRow, underRowButtons } from './SettingsRow';

/** Turning it on takes the password, then a code from the app, then the recovery codes. */
type Step =
  | { at: 'password' }
  | { at: 'scan'; setup: TwoStepSetup }
  | { at: 'recovery'; codes: string[] }
  | { at: 'off' };

export function TwoStep({ on }: { on: boolean }) {
  const { t } = useTranslation('settings');
  const [step, setStep] = useState<Step | null>(null);
  const start = useStartTwoStep();
  const turnOff = useTurnOffTwoStep();
  const close = () => setStep(null);
  return (
    <>
      <SettingsRow title={t('twoStep.title')} note={t('twoStep.about')}>
        <div className="flex shrink-0 items-center gap-4">
          <StatusLabel tone={on ? 'success' : 'muted'}>
            {t(on ? 'twoStep.on' : 'twoStep.off')}
          </StatusLabel>
          {!step && (
            <Button
              variant="secondary"
              size="sm"
              aria-label={t(on ? 'twoStep.turnOffLabel' : 'twoStep.turnOnLabel')}
              onClick={() => setStep({ at: on ? 'off' : 'password' })}
            >
              {t(on ? 'twoStep.turnOff' : 'twoStep.turnOn')}
            </Button>
          )}
        </div>
      </SettingsRow>
      {step?.at === 'password' && (
        <ConfirmPassword
          title={t('twoStep.passwordTitle')}
          text={t('twoStep.passwordText')}
          yes={t('twoStep.continue')}
          onYes={async (password) =>
            setStep({ at: 'scan', setup: await start.mutateAsync(password) })
          }
          onClose={close}
        />
      )}
      {step?.at === 'scan' && (
        <ScanCode
          link={step.setup.totpURI}
          onDone={() => {
            setStep({ at: 'recovery', codes: step.setup.backupCodes });
            showDone(t('twoStep.turnedOn'));
          }}
          onClose={close}
        />
      )}
      {step?.at === 'recovery' && <RecoveryCodes codes={step.codes} onSaved={close} />}
      {step?.at === 'off' && (
        <ConfirmPassword
          destructive
          title={t('twoStep.offTitle')}
          text={t('twoStep.offText')}
          yes={t('twoStep.turnOff')}
          onYes={async (password) => {
            await turnOff.mutateAsync(password);
            close();
            showDone(t('twoStep.turnedOff'));
          }}
          onClose={close}
        />
      )}
    </>
  );
}

function RecoveryCodes({ codes, onSaved }: { codes: string[]; onSaved: () => void }) {
  const { t } = useTranslation('settings');
  const { check } = useDiscard(true, t('twoStep.leave.text'), {
    title: t('twoStep.leave.title'),
    yes: t('twoStep.leave.yes'),
    no: t('twoStep.leave.no'),
  });
  return (
    <div className={underRow}>
      <div>
        <h4 className="row-title">{t('twoStep.saveTitle')}</h4>
        <p className="body text-muted-foreground">{t('twoStep.saveText')}</p>
      </div>
      <ul
        aria-label={t('twoStep.codes')}
        className="data body grid grid-cols-2 gap-x-4 gap-y-2 rounded-md bg-secondary p-4"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className={underRowButtons}>
        <Button onClick={onSaved}>{t('twoStep.saved')}</Button>
        <Button
          variant="secondary"
          onClick={() => void copyText(codes.join('\n'), t('twoStep.codesCopied'))}
        >
          {t('twoStep.copyCodes')}
        </Button>
      </div>
      {check}
    </div>
  );
}
