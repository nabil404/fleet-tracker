import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { PasswordField } from '@/components/form/password-field';
import { PasswordRules } from '@/components/form/password-rules';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/api-error';
import { AuthLayout } from '../components/AuthLayout';
import { ProblemMessage } from '../components/Message';
import { newPasswordSchema } from '../lib/new-password-schema';
import { formProblem, requestProblem } from '../lib/problems';
import { useReplaceResetLink, useResetPassword } from '../queries';
import { RESET_STOPS } from '../lib/stops';

const schema = z
  .object({ password: newPasswordSchema, repeated: z.string() })
  .refine(({ password, repeated }) => password === repeated, {
    path: ['repeated'],
    message: 'passwordsDiffer',
  });
const route = getRouteApi('/(auth)/reset-password');

function BackToSignIn() {
  const { t } = useTranslation('auth');
  return (
    <Link to="/sign-in" className="text-link">
      {t('backToSignIn')}
    </Link>
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const { token } = route.useSearch();
  const save = useResetPassword();
  const { control, formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '', repeated: '' },
  });
  const password = useWatch({ control, name: 'password' });
  const { errors } = formState;

  const expired = save.error instanceof ApiError && save.error.code === 'AUTH_INVALID_TOKEN';
  if (!token || expired) return <LinkExpired />;

  const refused = save.error instanceof ApiError && save.error.code === 'VALIDATION_FAILED';
  return (
    <AuthLayout
      title={t('reset.title')}
      intro={t('reset.intro')}
      footer={<BackToSignIn />}
      route={{ stops: RESET_STOPS, at: 2 }}
    >
      <ProblemMessage
        problem={formProblem(errors, ['password', 'repeated']) ?? requestProblem(save.error)}
      />
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={handleSubmit((values) =>
          save.mutate({ token, newPassword: values.password }),
        )}
      >
        <FieldGroup>
          <PasswordField
            label={t('reset.password')}
            autoComplete="new-password"
            invalid={!!errors.password || refused}
            {...register('password')}
          />
          <PasswordRules password={password} />
          <PasswordField
            label={t('reset.repeated')}
            autoComplete="new-password"
            invalid={!!errors.repeated}
            {...register('repeated')}
          />
        </FieldGroup>
        <Button type="submit" busy={save.isPending}>
          {t(save.isPending ? 'busy.saving' : 'reset.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}

function LinkExpired() {
  const { t } = useTranslation('auth');
  const send = useReplaceResetLink();
  return (
    <AuthLayout
      title={t('linkExpired.title')}
      intro={t('linkExpired.intro')}
      footer={<BackToSignIn />}
      route={{ stops: RESET_STOPS, at: 1, tone: 'danger', note: t('linkExpired.note') }}
    >
      <ProblemMessage problem={requestProblem(send.error)} />
      <div className="flex flex-col gap-3">
        <Button busy={send.isPending} onClick={() => send.mutate()}>
          {t(send.isPending ? 'busy.sending' : 'linkExpired.submit')}
        </Button>
        <Button asChild variant="secondary">
          <Link to="/forgot-password">{t('linkExpired.otherEmail')}</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
