import { useState, type FormEvent } from 'react';
import { cn } from 'cn';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { ApiError } from '@/lib/api-error';
import { problemText } from '@/lib/fleet-problems';
import { copyText } from '../lib/copy-text';
import { useTurnOnTwoStep } from '../queries';
import { underRow, underRowButtons } from './SettingsRow';

const CODE_LENGTH = 6;

/** `link` is the otpauth:// address for the authenticator app. */
export function ScanCode({
  link,
  onDone,
  onClose,
}: {
  link: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(['settings', 'common']);
  const turnOn = useTurnOnTwoStep();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');
  const key = new URL(link).searchParams.get('secret') ?? '';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (turnOn.isPending) return;
    if (code.length < CODE_LENGTH) return setProblem(t('twoStep.codeShort'));
    try {
      await turnOn.mutateAsync(code);
      onDone();
    } catch (error) {
      setCode('');
      setProblem(
        error instanceof ApiError && error.code === 'AUTH_ACCOUNT_LOCKED'
          ? t('twoStep.locked', { count: Math.ceil(Number(error.params.retryAfterSeconds) / 60) })
          : problemText(error as Error),
      );
    }
  };

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className={cn(underRow, 'wide:max-w-140')}>
      <div>
        <h4 className="row-title">{t('twoStep.scanTitle')}</h4>
        <p className="body text-muted-foreground">{t('twoStep.scanText')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        {/* Black on white in both themes, because many scanners cannot read the reverse. */}
        <QRCodeSVG
          value={link}
          title={t('twoStep.qr')}
          size={200}
          level="M"
          marginSize={4}
          className="shrink-0 rounded-lg border"
        />
        <div className="flex min-w-0 flex-[1_1_200px] flex-col items-start gap-3">
          <div className="body">
            <p>{t('twoStep.byHand')}</p>
            {/* Four groups of four on a line. */}
            <p className="data mt-1 max-w-[20ch]">{key.match(/.{1,4}/g)?.join(' ')}</p>
          </div>
          <Button variant="secondary" onClick={() => void copyText(key, t('twoStep.keyCopied'))}>
            {t('twoStep.copyKey')}
          </Button>
        </div>
      </div>
      <div className="max-w-100">
        <p aria-hidden className="caption mb-1.5 text-muted-foreground">
          {t('twoStep.code')}
        </p>
        <InputOTP
          aria-label={t('twoStep.code')}
          aria-invalid={!!problem}
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          pattern={REGEXP_ONLY_DIGITS}
          value={code}
          onChange={(next) => {
            setCode(next);
            // Clearing the boxes after a wrong code comes here too.
            if (next) setProblem('');
          }}
        >
          <InputOTPGroup>
            {Array.from({ length: CODE_LENGTH }, (_, index) => (
              <InputOTPSlot key={index} index={index} aria-invalid={!!problem} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {problem && (
          <p role="alert" className="caption mt-1 text-destructive">
            {problem}
          </p>
        )}
      </div>
      <div className={underRowButtons}>
        <Button type="submit" disabled={turnOn.isPending}>
          {t('twoStep.turnOn')}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {t('common:form.cancel')}
        </Button>
      </div>
    </form>
  );
}
