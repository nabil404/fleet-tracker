import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { PasswordField } from '@/components/form/password-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/api-error';
import { AuthLayout } from '../components/AuthLayout';
import { CheckField, TextField } from '../components/Fields';
import { ProblemMessage } from '../components/Message';
import { formProblem, requestProblem } from '../lib/problems';
import { useSignIn } from '../queries';
import { SIGN_IN_STOPS } from '../lib/stops';

const schema = z.object({
  email: z.email('email'),
  password: z.string().min(1, 'passwordMissing'),
  rememberMe: z.boolean(),
});
const route = getRouteApi('/(auth)/sign-in');

export function SignInPage() {
  const { t } = useTranslation('auth');
  const signIn = useSignIn(route.useSearch().redirect);
  const { control, formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const { errors } = formState;
  // Also after the answer, until the fleet or the next step opens.
  const busy = signIn.isPending || signIn.isSuccess;
  const wrongPassword =
    signIn.error instanceof ApiError && signIn.error.code === 'AUTH_INVALID_CREDENTIALS';
  return (
    <AuthLayout
      title={t('signIn.title')}
      intro={t('signIn.intro')}
      footer={t('signIn.footer')}
      route={{
        stops: SIGN_IN_STOPS,
        at: 0,
        ...(busy && { note: t('route.signingIn') }),
        ...(wrongPassword && { tone: 'danger', note: t('signIn.refused') }),
      }}
    >
      <ProblemMessage
        problem={formProblem(errors, ['email', 'password']) ?? requestProblem(signIn.error)}
      />
      <form
        noValidate
        className="flex flex-col gap-6"
        // The problem goes away once the person starts to correct it.
        onChange={() => signIn.isError && signIn.reset()}
        onSubmit={handleSubmit((values) => signIn.mutate(values))}
      >
        <FieldGroup>
          <TextField
            label={t('fields.workEmail')}
            type="email"
            autoComplete="username"
            placeholder={t('fields.emailPlaceholder')}
            invalid={!!errors.email}
            {...register('email')}
          />
          <PasswordField
            label={t('fields.password')}
            autoComplete="current-password"
            invalid={!!errors.password || wrongPassword}
            action={
              <Link to="/forgot-password" className="caption text-link">
                {t('forgotPassword')}
              </Link>
            }
            {...register('password')}
          />
          <Controller
            control={control}
            name="rememberMe"
            render={({ field }) => (
              <CheckField
                label={t('signIn.remember')}
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </FieldGroup>
        <Button type="submit" busy={busy}>
          {t(busy ? 'busy.signingIn' : 'signIn.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
