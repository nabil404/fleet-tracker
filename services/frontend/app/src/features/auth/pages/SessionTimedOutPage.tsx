import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { PasswordField } from '@/components/form/password-field';
import { Button } from '@/components/ui/button';
import { initials } from '@/lib/format';
import { AuthLayout } from '../components/AuthLayout';
import { ProblemMessage, SuccessMessage } from '../components/Message';
import { formProblem, requestProblem } from '../lib/problems';
import { useSignIn } from '../queries';
import { SESSION_STOPS } from '../lib/stops';

const schema = z.object({ password: z.string().min(1, 'passwordMissing') });
const route = getRouteApi('/(auth)/session-timed-out');

export function SessionTimedOutPage() {
  const { t } = useTranslation('auth');
  const { account } = route.useLoaderData();
  const { redirect } = route.useSearch();
  const signIn = useSignIn(redirect);
  const { formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '' },
  });

  return (
    <AuthLayout
      title={t('sessionTimedOut.title')}
      intro={t('sessionTimedOut.intro')}
      footer={
        <Link to="/forgot-password" className="text-link">
          {t('forgotPassword')}
        </Link>
      }
      route={
        signIn.isSuccess
          ? { stops: SESSION_STOPS, at: 2, tone: 'success', note: t('route.openingNow') }
          : { stops: SESSION_STOPS, at: 1, tone: 'warning', note: t('sessionTimedOut.paused') }
      }
    >
      {signIn.isSuccess && <SuccessMessage title={t('sessionTimedOut.accepted')} />}
      <ProblemMessage
        problem={formProblem(formState.errors, ['password']) ?? requestProblem(signIn.error)}
      />
      <div className="flex items-center gap-3 rounded-lg border bg-secondary p-4">
        <Avatar size="lg" aria-hidden>
          <AvatarFallback>{initials(account.name)}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col">
          <span className="row-title wrap-anywhere">{account.name}</span>
          <span className="caption wrap-anywhere text-muted-foreground">{account.email}</span>
        </div>
      </div>
      <form
        noValidate
        className="flex flex-col gap-6"
        // The problem goes away once the person starts to correct it.
        onChange={() => signIn.isError && signIn.reset()}
        // The session had no "Keep me signed in", so the next one has none either.
        onSubmit={handleSubmit(({ password }) =>
          signIn.mutate({ email: account.email, password, rememberMe: false }),
        )}
      >
        {/* Lets a password manager fill in the right account. */}
        <input hidden readOnly type="email" autoComplete="username" value={account.email} />
        <PasswordField
          label={t('fields.password')}
          autoComplete="current-password"
          invalid={!!formState.errors.password || signIn.isError}
          {...register('password')}
        />
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={signIn.isSuccess} busy={signIn.isPending}>
            {t(signIn.isPending ? 'busy.signingIn' : 'sessionTimedOut.submit')}
          </Button>
          <Button asChild variant="secondary">
            <Link to="/sign-in">{t('sessionTimedOut.otherAccount')}</Link>
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
