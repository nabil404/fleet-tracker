import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import type { CompanyRole, InvitationPreview } from '@tracker/types/company';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { acceptInvitation } from '../auth-api';
import { AuthLayout } from '../components/auth-layout';
import { CheckField, PasswordField, TextField } from '../components/fields';
import { ProblemMessage, SuccessMessage } from '../components/message';
import { PasswordRules } from '../components/password-rules';
import { newPasswordSchema } from '../new-password-schema';
import { formProblem, requestProblem } from '../problems';
import { INVITE_STOPS } from '../stops';
import { forget, remember } from '../tab-memory';
import { useEnterApp } from '../use-sign-in';
import { useSignOut } from '../use-sign-out';

const schema = z.object({
  name: z.string().trim().min(1, 'nameMissing').max(100, 'nameMissing'),
  password: newPasswordSchema,
  acceptTerms: z.boolean().refine((accepted) => accepted, 'terms'),
});
type NewPerson = z.infer<typeof schema>;

const roleNames: Record<CompanyRole, string> = {
  owner: 'Owner',
  dispatcher: 'Dispatcher',
  viewer: 'Viewer',
};
const route = getRouteApi('/invite/$token');

export function InvitePage() {
  const { invite, signedInAs } = route.useLoaderData();
  const { token } = route.useParams();
  const navigate = useNavigate();
  const enterApp = useEnterApp(undefined);
  const signOut = useSignOut(`/invite/${token}`);
  const accept = useMutation({
    mutationFn: (person?: NewPerson) => acceptInvitation(token, person),
    onSuccess: (_, person) => {
      if (person) {
        forget('account');
        // Joining signs in with a kept session.
        remember('idleTimeout', false);
      }
      enterApp();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'INVITATION_SIGN_IN_REQUIRED') {
        void navigate({ to: '/sign-in', search: { redirect: `/invite/${token}` } });
      }
    },
  });

  const used = accept.error instanceof ApiError && accept.error.code === 'INVITATION_NOT_VALID';
  if (!invite || used) return <InviteExpired />;

  const { companyName, inviterName, email, role, hasAccount } = invite;
  const problem = requestProblem(accept.error);
  const otherAccount = hasAccount && signedInAs !== undefined && signedInAs !== email;
  return (
    <AuthLayout
      title={`Join ${companyName}`}
      intro={`${inviterName} invited you to ${companyName}. ${
        hasAccount ? 'Join with the account you have.' : 'Set a password to accept.'
      }`}
      footer={
        !signedInAs && (
          <>
            Already have an account?{' '}
            <Link to="/sign-in" search={{ redirect: `/invite/${token}` }} className="text-link">
              Sign in
            </Link>
          </>
        )
      }
      route={
        accept.isSuccess
          ? { stops: INVITE_STOPS, at: 1, tone: 'success', note: 'Opening now' }
          : { stops: INVITE_STOPS, at: 0 }
      }
    >
      {accept.isSuccess && <SuccessMessage title="Invite Accepted" />}
      {otherAccount ? (
        <>
          <ProblemMessage
            problem={
              requestProblem(signOut.error) ?? {
                title: 'Signed In as Someone Else',
                text: `You are signed in as ${signedInAs}. This invite is for another account.`,
              }
            }
          />
          <Details email={email} role={role} />
          <Button disabled={signOut.isPending} onClick={() => signOut.mutate()}>
            Use Another Account
          </Button>
        </>
      ) : hasAccount ? (
        <>
          <ProblemMessage problem={problem} />
          <Details email={email} role={role} />
          <Button
            disabled={accept.isPending || accept.isSuccess}
            onClick={() => accept.mutate(undefined)}
          >
            Join Fleet
          </Button>
        </>
      ) : (
        <NewPersonForm
          invite={invite}
          problem={problem}
          busy={accept.isPending || accept.isSuccess}
          onSubmit={(person) => accept.mutate(person)}
        />
      )}
    </AuthLayout>
  );
}

function NewPersonForm({
  invite,
  problem,
  busy,
  onSubmit,
}: {
  invite: InvitationPreview;
  problem: ReturnType<typeof requestProblem>;
  busy: boolean;
  onSubmit: (person: NewPerson) => void;
}) {
  const { control, formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', password: '', acceptTerms: false },
  });
  const password = useWatch({ control, name: 'password' });
  const { errors } = formState;
  return (
    <>
      <ProblemMessage
        problem={formProblem(errors, ['name', 'password', 'acceptTerms']) ?? problem}
      />
      <Details email={invite.email} role={invite.role} />
      <form noValidate className="flex flex-col gap-6" onSubmit={handleSubmit(onSubmit)}>
        {/* Lets a password manager save the password with the right account. */}
        <input hidden readOnly type="email" autoComplete="username" value={invite.email} />
        <FieldGroup>
          <TextField
            label="Full name"
            autoComplete="name"
            invalid={!!errors.name}
            {...register('name')}
          />
          <PasswordField
            label="Password"
            autoComplete="new-password"
            invalid={!!errors.password}
            {...register('password')}
          />
          <PasswordRules password={password} />
        </FieldGroup>
        <Controller
          control={control}
          name="acceptTerms"
          render={({ field }) => (
            <CheckField
              label="I agree to the Terms and Privacy Policy"
              checked={field.value}
              invalid={!!errors.acceptTerms}
              onChange={field.onChange}
            />
          )}
        />
        <Button type="submit" disabled={busy}>
          Join Fleet
        </Button>
      </form>
    </>
  );
}

function Details({ email, role }: { email: string; role: CompanyRole }) {
  return (
    <dl className="divide-y divide-divider rounded-lg border bg-secondary px-4 py-1.5">
      {[
        ['Email', email],
        ['Role', roleNames[role]],
      ].map(([name, value]) => (
        <div key={name} className="body flex justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-muted-foreground">{name}</dt>
          <dd className="min-w-0 text-right wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function InviteExpired() {
  return (
    <AuthLayout
      title="Invite Expired"
      intro="This invite is out of date or was already used. Ask your fleet admin to send you a new one."
      footer="Already joined? Sign in with your work email."
      route={{ stops: INVITE_STOPS, at: 0, tone: 'danger', note: 'Invite expired' }}
    >
      <Button asChild>
        <Link to="/sign-in">Go to Sign In</Link>
      </Button>
    </AuthLayout>
  );
}
