import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { requestResetLink } from '../auth-api';
import { AuthLayout } from '../components/auth-layout';
import { TextField } from '../components/fields';
import { ProblemMessage } from '../components/message';
import { formProblem, requestProblem } from '../problems';
import { RESET_STOPS } from '../stops';
import { remember } from '../tab-memory';

const schema = z.object({ email: z.email('email') });

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const request = useMutation({
    mutationFn: requestResetLink,
    onSuccess: (_, email) => {
      remember('resetEmail', email);
      void navigate({ to: '/check-email' });
    },
  });
  const { formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  return (
    <AuthLayout
      title="Reset Password"
      intro="Enter your work email and we will send you a link to set a new password."
      footer={
        <Link to="/sign-in" className="text-link">
          Back to sign in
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
          label="Work email"
          type="email"
          autoComplete="username"
          placeholder="name@company.com"
          invalid={!!formState.errors.email}
          {...register('email')}
        />
        <Button type="submit" disabled={request.isPending}>
          Send Link
        </Button>
      </form>
    </AuthLayout>
  );
}
