import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { verifyCode, verifyRecoveryCode } from '../auth-api';
import { AuthLayout } from '../components/auth-layout';
import { CheckField, TextField } from '../components/fields';
import { ProblemMessage, SuccessMessage } from '../components/message';
import { requestProblem } from '../problems';
import { SIGN_IN_STOPS } from '../stops';
import { useEnterApp, useShowLocked } from '../use-sign-in';

const CODE_LENGTH = 6;
const RECOVERY_CODE = /^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/;
const route = getRouteApi('/two-step');

export function TwoStepPage() {
  const { redirect } = route.useSearch();
  const enterApp = useEnterApp(redirect);
  const showLocked = useShowLocked();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const verify = useMutation({
    mutationFn: () => (recovery ? verifyRecoveryCode(code, trust) : verifyCode(code, trust)),
    onSuccess: enterApp,
    onError: (error) => {
      if (!showLocked(error) && !recovery) setCode('');
    },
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
    if (complete && !verify.isPending) verify.mutate();
  };

  return (
    <AuthLayout
      title="Enter Your Code"
      intro={
        recovery
          ? 'Enter one of the recovery codes you saved when you set up two-step sign-in.'
          : 'Open your authenticator app and enter the 6-digit code for Fleet Tracker.'
      }
      footer={
        <Link to="/sign-in" search={{ redirect }} className="text-link">
          Back to sign in
        </Link>
      }
      route={
        verify.isSuccess
          ? { stops: SIGN_IN_STOPS, at: 2, tone: 'success', note: 'Opening now' }
          : { stops: SIGN_IN_STOPS, at: 1, tone: verify.isError ? 'danger' : 'accent' }
      }
    >
      {verify.isSuccess && <SuccessMessage title="Code Accepted" />}
      <ProblemMessage problem={requestProblem(verify.error)} />
      <form className="flex flex-col gap-6" onSubmit={submit}>
        {recovery ? (
          <TextField
            key="recovery"
            autoFocus
            label="Recovery code"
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
            aria-label="6-digit code"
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
          label="Skip the code on this device for 30 days"
          checked={trust}
          onChange={setTrust}
        />
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={!complete || verify.isPending || verify.isSuccess}>
            Verify Code
          </Button>
          <Button type="button" variant="secondary" onClick={swap}>
            {recovery ? 'Use Authenticator App' : 'Use a Recovery Code'}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
