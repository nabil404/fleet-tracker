import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { requestResetLink, resetPassword } from '../auth-api';
import { AuthLayout } from '../components/auth-layout';
import { PasswordField } from '../components/fields';
import { ProblemMessage } from '../components/message';
import { PasswordRules } from '../components/password-rules';
import { newPasswordSchema } from '../new-password-schema';
import { formProblem, requestProblem } from '../problems';
import { RESET_STOPS } from '../stops';
import { recall } from '../tab-memory';

const schema = z
  .object({ password: newPasswordSchema, repeated: z.string() })
  .refine(({ password, repeated }) => password === repeated, {
    path: ['repeated'],
    message: 'passwordsDiffer',
  });
const route = getRouteApi('/reset-password');

const backToSignIn = (
  <Link to="/sign-in" className="text-link">
    Back to sign in
  </Link>
);

export function ResetPasswordPage() {
  const { token } = route.useSearch();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: ({ link, password }: { link: string; password: string }) =>
      resetPassword(link, password),
    // The used link must not stay behind the Back button.
    onSuccess: () => void navigate({ to: '/password-updated', replace: true }),
  });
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
      title="Set New Password"
      intro="Choose a password you have not used here before. This signs you out on every other device."
      footer={backToSignIn}
      route={{ stops: RESET_STOPS, at: 2 }}
    >
      <ProblemMessage
        problem={formProblem(errors, ['password', 'repeated']) ?? requestProblem(save.error)}
      />
      <form
        noValidate
        className="flex flex-col gap-6"
        onSubmit={handleSubmit((values) =>
          save.mutate({ link: token, password: values.password }),
        )}
      >
        <FieldGroup>
          <PasswordField
            label="New password"
            autoComplete="new-password"
            invalid={!!errors.password || refused}
            {...register('password')}
          />
          <PasswordRules password={password} />
          <PasswordField
            label="Repeat new password"
            autoComplete="new-password"
            invalid={!!errors.repeated}
            {...register('repeated')}
          />
        </FieldGroup>
        <Button type="submit" disabled={save.isPending}>
          Save Password
        </Button>
      </form>
    </AuthLayout>
  );
}

function LinkExpired() {
  const navigate = useNavigate();
  const send = useMutation({
    mutationFn: async () => {
      // Known only when this tab asked for the link.
      const email = recall('resetEmail');
      if (email) await requestResetLink(email);
      return email;
    },
    onSuccess: (email) => void navigate({ to: email ? '/check-email' : '/forgot-password' }),
  });
  return (
    <AuthLayout
      title="Link Expired"
      intro="Reset links work once, for 30 minutes. Send a new one to keep going."
      footer={backToSignIn}
      route={{ stops: RESET_STOPS, at: 1, tone: 'danger', note: 'Link expired' }}
    >
      <ProblemMessage problem={requestProblem(send.error)} />
      <div className="flex flex-col gap-3">
        <Button disabled={send.isPending} onClick={() => send.mutate()}>
          Send New Link
        </Button>
        <Button asChild variant="secondary">
          <Link to="/forgot-password">Use Another Email</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
