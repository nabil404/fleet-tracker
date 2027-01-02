import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import type { CompanyRole, InvitationPreview } from '@tracker/types/company';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { z } from 'zod';
import { PasswordField } from '@/components/form/password-field';
import { PasswordRules } from '@/components/form/password-rules';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { roleKeys } from '@/i18n/status-keys';
import { ApiError } from '@/lib/api-error';
import { AuthLayout } from '../components/AuthLayout';
import { CheckField, TextField } from '../components/Fields';
import { ProblemMessage, SuccessMessage } from '../components/Message';
import { newPasswordSchema } from '../lib/new-password-schema';
import { formProblem, requestProblem, type Problem } from '../lib/problems';
import { useAcceptInvitation, useSignOut } from '../queries';
import { INVITE_STOPS } from '../lib/stops';

const schema = z.object({
  name: z.string().trim().min(1, 'nameMissing').max(100, 'nameMissing'),
  password: newPasswordSchema,
  acceptTerms: z.boolean().refine((accepted) => accepted, 'terms'),
});
type NewPerson = z.infer<typeof schema>;

const route = getRouteApi('/(auth)/invite/$token');

export function InvitePage() {
  const { t } = useTranslation('auth');
  const { invite, signedInAs } = route.useLoaderData();
  const { token } = route.useParams();
  const signOut = useSignOut(`/invite/${token}`);
  const accept = useAcceptInvitation(token);

  const used = accept.error instanceof ApiError && accept.error.code === 'INVITATION_NOT_VALID';
  if (!invite || used) return <InviteExpired />;

  const { companyName, inviterName, email, role, hasAccount } = invite;
  const problem = requestProblem(accept.error);
  const otherAccount = hasAccount && signedInAs !== undefined && signedInAs !== email;
  return (
    <AuthLayout
      title={t('invite.title', { company: companyName })}
      intro={t(hasAccount ? 'invite.introAccount' : 'invite.introNew', {
        inviter: inviterName,
        company: companyName,
      })}
      footer={
        !signedInAs && (
          <Trans
            t={t}
            i18nKey="invite.footer"
            components={{
              signIn: (
                <Link to="/sign-in" search={{ redirect: `/invite/${token}` }} className="text-link" />
              ),
            }}
          />
        )
      }
      route={
        accept.isSuccess
          ? { stops: INVITE_STOPS, at: 1, tone: 'success', note: t('route.openingNow') }
          : { stops: INVITE_STOPS, at: 0 }
      }
    >
      {accept.isSuccess && <SuccessMessage title={t('invite.accepted')} />}
      {otherAccount ? (
        <>
          <ProblemMessage
            problem={
              requestProblem(signOut.error) ?? {
                key: 'otherAccount',
                values: { email: signedInAs },
              }
            }
          />
          <Details email={email} role={role} />
          <Button busy={signOut.isPending} onClick={() => signOut.mutate()}>
            {t('invite.otherAccount')}
          </Button>
        </>
      ) : hasAccount ? (
        <>
          <ProblemMessage problem={problem} />
          <Details email={email} role={role} />
          <Button
            disabled={accept.isSuccess}
            busy={accept.isPending}
            onClick={() => accept.mutate(undefined)}
          >
            {t(accept.isPending ? 'busy.joining' : 'invite.submit')}
          </Button>
        </>
      ) : (
        <NewPersonForm
          invite={invite}
          problem={problem}
          busy={accept.isPending}
          done={accept.isSuccess}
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
  done,
  onSubmit,
}: {
  invite: InvitationPreview;
  problem: Problem | undefined;
  busy: boolean;
  done: boolean;
  onSubmit: (person: NewPerson) => void;
}) {
  const { t } = useTranslation('auth');
  const { control, formState, handleSubmit, register } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: invite.name, password: '', acceptTerms: false },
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
            label={t('invite.name')}
            autoComplete="name"
            invalid={!!errors.name}
            {...register('name')}
          />
          <PasswordField
            label={t('fields.password')}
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
              label={t('invite.terms')}
              checked={field.value}
              invalid={!!errors.acceptTerms}
              onChange={field.onChange}
            />
          )}
        />
        <Button type="submit" disabled={done} busy={busy}>
          {t(busy ? 'busy.joining' : 'invite.submit')}
        </Button>
      </form>
    </>
  );
}

function Details({ email, role }: { email: string; role: CompanyRole }) {
  const { t } = useTranslation(['auth', 'common']);
  return (
    <dl className="divide-y divide-divider rounded-lg border bg-secondary px-4 py-1.5">
      {[
        [t('fields.email'), email],
        [t('invite.role'), t(roleKeys[role])],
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
  const { t } = useTranslation('auth');
  return (
    <AuthLayout
      title={t('inviteExpired.title')}
      intro={t('inviteExpired.intro')}
      footer={t('inviteExpired.footer')}
      route={{ stops: INVITE_STOPS, at: 0, tone: 'danger', note: t('inviteExpired.note') }}
    >
      <Button asChild>
        <Link to="/sign-in">{t('inviteExpired.signIn')}</Link>
      </Button>
    </AuthLayout>
  );
}
