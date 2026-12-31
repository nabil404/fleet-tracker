import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '../components/auth-layout';
import { PasswordField } from '../components/fields';
import { ProblemMessage, SuccessMessage } from '../components/message';
import { formProblem, requestProblem } from '../problems';
import { SESSION_STOPS } from '../stops';
import { useSignIn } from '../use-sign-in';

const schema = z.object({ password: z.string().min(1, 'passwordMissing') });
const route = getRouteApi('/session-timed-out');

export function SessionTimedOutPage() {
  const { account } = route.useLoaderData();
  const { redirect } = route.useSearch();
  const signIn = useSignIn(redirect);
  const { formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '' },
  });

  return (
    <AuthLayout
      title="Session Timed Out"
      intro="You were signed out after 30 minutes without activity. Enter your password to go back to the screen you left."
      footer={
        <Link to="/forgot-password" className="text-link">
          Forgot password?
        </Link>
      }
      route={
        signIn.isSuccess
          ? { stops: SESSION_STOPS, at: 2, tone: 'success', note: 'Opening now' }
          : { stops: SESSION_STOPS, at: 1, tone: 'warning', note: 'Paused' }
      }
    >
      {signIn.isSuccess && <SuccessMessage title="Signed In" />}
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
          label="Password"
          autoComplete="current-password"
          invalid={!!formState.errors.password || signIn.isError}
          {...register('password')}
        />
        <div className="flex flex-col gap-3">
          <Button type="submit" disabled={signIn.isPending || signIn.isSuccess}>
            Sign In
          </Button>
          <Button asChild variant="secondary">
            <Link to="/sign-in">Use Another Account</Link>
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const [first = '', last = ''] = [words[0], words.length > 1 ? words.at(-1) : ''];
  return [first, last].map((word) => Array.from(word)[0] ?? '').join('').toUpperCase();
}
