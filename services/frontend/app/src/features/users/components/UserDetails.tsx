import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { isAdmin } from '@tracker/types/access';
import type { User } from '@tracker/types/users';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { Initials } from '@/components/initials';
import { DetailsBox, DetailsPanel, LockNote } from '@/components/list/details-panel';
import { DetailsHeadSkeleton, DetailsSkeleton } from '@/components/list/details-skeleton';
import { Tabs } from '@/components/list/tabs';
import { EmptyPanel, Facts, type Fact } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { roleKeys } from '@/i18n/status-keys';
import { ApiError } from '@/lib/api-error';
import { problemText, showProblem } from '@/lib/fleet-problems';
import { formatAgo, formatDate } from '@/lib/format';
import { showDone, showFailed } from '@/lib/toast';
import { useMe } from '../hooks/use-me';
import { useWithMail } from '../hooks/use-with-mail';
import { isInvited, lockKey, rightsOver } from '../lib/rights';
import {
  newOwnersQuery,
  useResendInvitation,
  useRestoreAccess,
  useSendPasswordReset,
  useSuspendUser,
  userQuery,
} from '../queries';
import { RemoveUser } from './RemoveUser';
import { RoleAccess } from './RoleAccess';
import { UserStatusLabel } from './UserStatusLabel';

/** `known` is the user from the list, to show while the details load. */
export function UserDetails({
  id,
  known,
  onClose,
}: {
  id: string;
  known: User | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation(['users', 'common']);
  const [tab, setTab] = useState<'overview' | 'access'>('overview');
  const { data: user, error } = useQuery({ ...userQuery(id), placeholderData: known });
  return (
    <DetailsPanel
      label={t('details.label')}
      onClose={onClose}
      head={
        user ? (
          <div className="flex min-w-0 items-start gap-3">
            <Initials name={user.name} size="size-12 text-base" />
            <div className="min-w-0">
              <h2 className="section-title wrap-anywhere">{user.name}</h2>
              <p className="caption text-muted-foreground">{t(roleKeys[user.role])}</p>
              <UserStatusLabel status={user.status} className="body mt-2" />
            </div>
          </div>
        ) : (
          !error && <DetailsHeadSkeleton />
        )
      }
    >
      {user ? (
        <>
          <Tabs
            small
            label={t('common:details.tabs')}
            tabs={[
              { id: 'overview', name: t('common:details.overview') },
              { id: 'access', name: t('details.access') },
            ]}
            current={tab}
            onPick={setTab}
          />
          {tab === 'overview' ? (
            <>
              <UserFacts user={user} />
              <Actions user={user} onRemoved={onClose} />
            </>
          ) : (
            <RoleAccess role={user.role} />
          )}
        </>
      ) : error ? (
        <EmptyPanel text={problemText(error)} />
      ) : (
        <DetailsSkeleton />
      )}
    </DetailsPanel>
  );
}

function UserFacts({ user }: { user: User }) {
  const { t } = useTranslation(['users', 'common']);
  const now = useNow();
  const { email, phoneNumber, depots } = user;
  const facts: Fact[] =
    'joinedAt' in user
      ? [
          {
            name: t('details.lastActive'),
            value: user.lastActiveAt
              ? formatAgo(new Date(user.lastActiveAt), now)
              : t('notAvailable'),
            tone: user.lastActiveAt ? undefined : 'muted',
          },
          {
            name: t('details.twoStep'),
            value: t(user.twoStepOn ? 'details.on' : 'details.off'),
            tone: user.twoStepOn ? 'success' : 'accent',
          },
          { name: t('details.joined'), value: formatDate(new Date(user.joinedAt)) },
        ]
      : [
          { name: t('details.invitedBy'), value: user.invitedBy },
          {
            name: t('details.link'),
            value: t(user.status === 'invited' ? 'details.waiting' : 'details.expired'),
            tone: user.status === 'invited' ? undefined : 'accent',
          },
        ];
  return (
    <Facts
      facts={[
        { name: t('details.email'), value: email, below: true },
        {
          name: t('details.phone'),
          value: phoneNumber ?? t('common:notAdded'),
          tone: phoneNumber ? undefined : 'muted',
        },
        {
          name: t(depots && depots.length > 1 ? 'details.depots' : 'details.depot'),
          value: depots?.map(({ name }) => name).join(', ') ?? t('common:depotFilter.all'),
        },
        ...facts,
      ]}
    />
  );
}

function Actions({ user, onRemoved }: { user: User; onRemoved: () => void }) {
  const { t } = useTranslation('users');
  const me = useMe();
  const { id, name, status } = user;
  const rights = rightsOver(me, user);
  const resend = useResendInvitation(id);
  const reset = useSendPasswordReset(id);
  const restore = useRestoreAccess(id);

  if (!rights.details) {
    return (
      <DetailsBox>
        <LockNote>{t(lockKey(user))}</LockNote>
      </DetailsBox>
    );
  }
  return (
    <DetailsBox>
      {rights.access && isInvited(user) && (
        <Button
          variant={status === 'inviteExpired' ? 'default' : 'secondary'}
          busy={resend.isPending}
          onClick={() =>
            resend.mutate(undefined, {
              onSuccess: () => showDone(t('done.invited', { name })),
              onError: (error) =>
                error instanceof ApiError && error.code === 'DEPOT_REMOVED'
                  ? void showFailed(t('problems.depotRemoved', { depot: error.params.depotName }))
                  : showProblem(error),
            })
          }
        >
          {t('details.resend')}
        </Button>
      )}
      <Button variant="secondary" asChild>
        <Link to="/users/$userId/edit" params={{ userId: id }} search={true}>
          {t('edit')}
        </Link>
      </Button>
      {rights.isMe && user.role === 'owner' && <Transfer />}
      {rights.access && status === 'active' && (
        <>
          <Button
            variant="secondary"
            busy={reset.isPending}
            onClick={() =>
              reset.mutate(undefined, {
                onSuccess: () => showDone(t('done.reset', { name })),
                onError: showProblem,
              })
            }
          >
            {t('details.reset')}
          </Button>
          <Suspend user={user} />
        </>
      )}
      {rights.access && status === 'suspended' && (
        <Button
          variant="secondary"
          busy={restore.isPending}
          onClick={() =>
            restore.mutate(undefined, {
              onSuccess: () => showDone(t('done.canSignIn', { name })),
              onError: showProblem,
            })
          }
        >
          {t('details.restore')}
        </Button>
      )}
      {rights.access && isInvited(user) && <RemoveUser user={user} onRemoved={onRemoved} />}
    </DetailsBox>
  );
}

/** For the owner, when there is an admin to transfer the company to. */
function Transfer() {
  const { t } = useTranslation('users');
  const { data } = useQuery(newOwnersQuery(''));
  if (!data) return null;
  if (data.choices.length === 0) return <LockNote>{t('details.needsHeir')}</LockNote>;
  return (
    <Button variant="secondary" asChild>
      <Link to="/users/transfer" search={true}>
        {t('details.transfer')}
      </Link>
    </Button>
  );
}

function Suspend({ user }: { user: User }) {
  const { t } = useTranslation(['users', 'common']);
  const withMail = useWithMail();
  const [asking, setAsking] = useState(false);
  const suspend = useSuspendUser(user);
  return (
    <>
      <Button
        variant="secondary"
        className="text-destructive"
        busy={suspend.isPending}
        onClick={() => setAsking(true)}
      >
        {t('suspend.button')}
      </Button>
      <ConfirmPopup
        open={asking}
        title={t('suspend.title', { name: user.name })}
        text={withMail(t('suspend.text'), isAdmin(user.role))}
        yes={t('suspend.button')}
        no={t('common:form.cancel')}
        onYes={() => {
          setAsking(false);
          suspend.mutate(undefined, { onError: showProblem });
        }}
        onNo={() => setAsking(false)}
      />
    </>
  );
}
