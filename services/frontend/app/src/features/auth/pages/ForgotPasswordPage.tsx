import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/AuthLayout';
import { TextField } from '../components/Fields';
import { ProblemMessage } from '../components/Message';
import { formProblem, requestProblem } from '../lib/problems';
import { useRequestResetLink } from '../queries';
import { RESET_STOPS } from '../lib/stops';

const schema = z.object({ email: z.email('email') });

export function ForgotPasswordPage() {
  const { t } = useTranslation('auth');
  const request = useRequestResetLink();
  const { formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  return (
    <AuthLayout
      title={t('forgot.title')}
      intro={t('forgot.intro')}
      footer={
        <Link to="/sign-in" className="text-link">
          {t('backToSignIn')}
        </Link>
      }
      route={{ stops: RESET_STOPS, at: 0 }}
    >
      <ProblemMessage
        problem={formProblem(formState.errors, ['email']) ?? requestProblem(request.error)}
      />
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={handleSubmit(({ email }) => request.mutate(email))}
      >
        <TextField
          label={t('fields.workEmail')}
          type="email"
          autoComplete="username"
          placeholder={t('fields.emailPlaceholder')}
          invalid={!!formState.errors.email}
          {...register('email')}
        />
        <Button type="submit" busy={request.isPending}>
          {t(request.isPending ? 'busy.sending' : 'forgot.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}
