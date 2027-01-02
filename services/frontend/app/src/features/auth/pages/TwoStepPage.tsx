import { useState, type FormEvent } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { AuthLayout } from '../components/AuthLayout';
import { CheckField, TextField } from '../components/Fields';
import { ProblemMessage, SuccessMessage } from '../components/Message';
import { requestProblem } from '../lib/problems';
import { useVerifyCode } from '../queries';
import { SIGN_IN_STOPS } from '../lib/stops';

const CODE_LENGTH = 6;
const RECOVERY_CODE = /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/;
const route = getRouteApi('/(auth)/two-step');

export function TwoStepPage() {
  const { t } = useTranslation('auth');
  const { redirect } = route.useSearch();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const verify = useVerifyCode(redirect, () => {
    if (!recovery) setCode('');
  });

  const complete = recovery ? RECOVERY_CODE.test(code) : code.length === CODE_LENGTH;
  const change = (next: string) => {
    if (verify.isError) verify.reset();
    setCode(recovery ? next.trim().toLowerCase() : next);
  };
  const swap = () => {
    verify.reset();
    setCode('');
    setRecovery(!recovery);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (complete && !verify.isPending) verify.mutate({ recovery, code, trustDevice: trust });
  };

  return (
    <AuthLayout
      title={t('twoStep.title')}
      intro={t(recovery ? 'twoStep.introRecovery' : 'twoStep.intro')}
      footer={
        <Link to="/sign-in" search={{ redirect }} className="text-link">
          {t('backToSignIn')}
        </Link>
      }
      route={
        verify.isSuccess
          ? { stops: SIGN_IN_STOPS, at: 2, tone: 'success', note: t('route.openingNow') }
          : { stops: SIGN_IN_STOPS, at: 1, tone: verify.isError ? 'danger' : 'accent' }
      }
    >
      {verify.isSuccess && <SuccessMessage title={t('twoStep.accepted')} />}
      <ProblemMessage problem={requestProblem(verify.error)} />
      <form className="flex flex-col gap-6" onSubmit={submit}>
        {recovery ? (
          <TextField
            key="recovery"
            autoFocus
            label={t('twoStep.recoveryCode')}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="xxxx-xxxx-xxxx"
            invalid={verify.isError}
            value={code}
            onChange={(event) => change(event.target.value)}
          />
        ) : (
          <InputOTP
            key="app"
            autoFocus
            aria-label={t('twoStep.code')}
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH}
            pattern={REGEXP_ONLY_DIGITS}
            value={code}
            onChange={change}
          >
            <InputOTPGroup>
              {Array.from({ length: CODE_LENGTH }, (_, index) => (
                <InputOTPSlot key={index} index={index} aria-invalid={verify.isError} />
              ))}
            </InputOTPGroup>
          </InputOTP>
        )}
        <CheckField
          label={t('twoStep.trust')}
          checked={trust}
          onChange={setTrust}
        />
        <div className="flex flex-col gap-3">
          <Button
            type="submit"
            disabled={!complete || verify.isSuccess}
            busy={verify.isPending}
          >
            {t(verify.isPending ? 'busy.verifying' : 'twoStep.submit')}
          </Button>
          <Button type="button" variant="secondary" onClick={swap}>
            {t(recovery ? 'twoStep.useApp' : 'twoStep.useRecovery')}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
