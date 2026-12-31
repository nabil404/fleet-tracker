import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { AuthLayout } from '../components/auth-layout';
import { CheckField, PasswordField, TextField } from '../components/fields';
import { ProblemMessage } from '../components/message';
import { formProblem, requestProblem } from '../problems';
import { SIGN_IN_STOPS } from '../stops';
import { useSignIn } from '../use-sign-in';

const schema = z.object({
  email: z.email('email'),
  password: z.string().min(1, 'passwordMissing'),
  rememberMe: z.boolean(),
});
const route = getRouteApi('/sign-in');

export function SignInPage() {
  const signIn = useSignIn(route.useSearch().redirect);
  const { control, formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const { errors } = formState;
  const wrongPassword =
    signIn.error instanceof ApiError && signIn.error.code === 'AUTH_INVALID_CREDENTIALS';
  return (
    <AuthLayout
      title="Sign In"
      intro="Use your work account to open your fleet."
      footer="No account yet? Ask your fleet admin to invite you."
      route={{
        stops: SIGN_IN_STOPS,
        at: 0,
        ...(wrongPassword && { tone: 'danger', note: 'Not signed in' }),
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
            label="Work email"
            type="email"
            autoComplete="username"
            placeholder="name@company.com"
            invalid={!!errors.email}
            {...register('email')}
          />
          <PasswordField
            label="Password"
            autoComplete="current-password"
            invalid={!!errors.password || wrongPassword}
            action={
              <Link to="/forgot-password" className="caption text-link">
                Forgot password?
              </Link>
            }
            {...register('password')}
          />
          <Controller
            control={control}
            name="rememberMe"
            render={({ field }) => (
              <CheckField
                label="Keep me signed in on this device"
                checked={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </FieldGroup>
        <Button type="submit" disabled={signIn.isPending}>
          Sign In
        </Button>
      </form>
    </AuthLayout>
  );
}
