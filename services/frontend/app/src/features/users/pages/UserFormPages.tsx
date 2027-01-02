import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { mayEdit } from '@tracker/types/access';
import type { User } from '@tracker/types/users';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ConfirmPopup } from '@/components/form/confirm-popup';
import { FormBar } from '@/components/form/form-bar';
import { FormColumns, FormEnd, FormNote } from '@/components/form/form-page';
import { FormPlaceholder } from '@/components/form/form-placeholder';
import { FormSelect } from '@/components/form/form-select';
import { FieldGrid, TextField } from '@/components/form/text-field';
import { EmptyPanel, Panel, PanelHead } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { useRefreshMe } from '@/features/auth';
import { useSearchText } from '@/hooks/search-text';
import { useDiscardCheck } from '@/hooks/use-discard-check';
import { roleKeys } from '@/i18n/status-keys';
import { showRefusal } from '@/lib/fleet-problems';
import { changesOf } from '@/lib/form';
import { showDone } from '@/lib/toast';
import { DepotsField } from '../components/DepotsField';
import { RemoveUser } from '../components/RemoveUser';
import { RoleAccess } from '../components/RoleAccess';
import { UserFormSkeleton } from '../components/Skeletons';
import { useMe } from '../hooks/use-me';
import { lockKey, rightsOver } from '../lib/rights';
import { ROLES } from '../lib/search';
import {
  bodyOf,
  formOf,
  hasDepots,
  REFUSED_FIELDS,
  userForm,
  type UserForm,
} from '../lib/user-form';
import { useInviteUser, userQuery, useUpdateUser } from '../queries';

const route = getRouteApi('/_app/users/$userId/edit');
const FORM = 'user';

export function InviteUserPage() {
  return <UserFormPage />;
}

export function EditUserPage() {
  const { t } = useTranslation('users');
  const { userId } = route.useParams();
  const { data: user, error } = useQuery(userQuery(userId));
  const me = useMe();
  const locked = user && !rightsOver(me, user).details;
  if (!user || locked) {
    return (
      <FormPlaceholder
        to="/users"
        list={t('title')}
        title={t('edit')}
        error={error}
        locked={locked && t(lockKey(user))}
        skeleton={<UserFormSkeleton />}
      />
    );
  }
  return <UserFormPage key={userId} user={user} />;
}

/** Without a user it invites one. */
function UserFormPage({ user }: { user?: User }) {
  const { t } = useTranslation(['users', 'common']);
  const navigate = useNavigate();
  const { setText } = useSearchText();
  const me = useMe();
  const isMe = !!user && rightsOver(me, user).isMe;
  const mayAddAdmin = mayEdit(me.role, 'admins');
  const refreshMe = useRefreshMe();
  const invite = useInviteUser();
  const update = useUpdateUser(user?.id ?? '');
  const saving = invite.isPending || update.isPending;
  // What the person saw when the form opened. The query can bring newer values.
  const [before] = useState(() => formOf(user));
  const form = useForm({ resolver: zodResolver(userForm), defaultValues: before });
  const { errors, isDirty } = form.formState;
  const role = useWatch({ control: form.control, name: 'role' });
  const roleTitle = t(hasDepots(role) ? 'form.roleAndDepots' : 'form.role');
  /** Waits for a Yes, because the change is about a fleet admin. */
  const [asking, setAsking] = useState<UserForm | null>(null);
  const discardCheck = useDiscardCheck(
    isDirty,
    user ? t('discard.edit', { name: user.name }) : t('discard.new'),
  );

  async function save(values: UserForm) {
    setAsking(null);
    try {
      const changes = changesOf(bodyOf(before), bodyOf(values));
      const saved = !user
        ? await invite.mutateAsync({ ...bodyOf(values), email: values.email })
        : Object.keys(changes).length > 0
          ? await update.mutateAsync(changes)
          : user;
      const { id, name } = saved;
      if (!user) showDone(t('done.invited', { name }));
      else if (saved !== user) showDone(t('done.saved', { name }));
      // A search could hide the new user.
      if (!user) setText('');
      await navigate({ to: '/users', search: { user: id }, ignoreBlocker: true });
      // The page header shows their name.
      if (isMe && saved !== user) await refreshMe();
    } catch (error) {
      showRefusal<UserForm>(error as Error, REFUSED_FIELDS, form.setError);
    }
  }
  const submit = form.handleSubmit((values) =>
    (values.role === 'admin') === (before.role === 'admin') ? save(values) : setAsking(values),
  );

  const makesAdmin = asking?.role === 'admin';
  const question = {
    name: asking?.name,
    role: asking?.role ? t(roleKeys[asking.role]) : '',
  };
  return (
    <div className="flex flex-col wide:gap-3">
      <FormBar
        to="/users"
        list={t('title')}
        title={user ? t('editTitle', { name: user.name }) : t('add')}
      >
        <Button type="submit" form={FORM} busy={saving}>
          {saving
            ? t(user ? 'common:form.saving' : 'common:form.sending')
            : t(user ? 'common:form.save' : 'form.send')}
        </Button>
      </FormBar>
      <FormNote errors={errors} />
      <form id={FORM} noValidate onSubmit={submit}>
        <FormColumns
          busy={saving}
          left={
            <>
              <Panel aria-label={t('form.details')}>
                <PanelHead
                  title={t('form.details')}
                  note={user ? undefined : t('form.detailsIntro')}
                />
                <FieldGrid>
                  <TextField
                    label={t('form.name')}
                    maxLength={100}
                    error={errors.name?.message}
                    {...form.register('name')}
                  />
                  <TextField
                    label={t('form.email')}
                    type="email"
                    maxLength={320}
                    readOnly={!!user}
                    hint={user && t('form.emailLocked')}
                    error={errors.email?.message}
                    {...form.register('email')}
                  />
                  <TextField
                    label={t('form.phone')}
                    type="tel"
                    error={errors.phoneNumber?.message}
                    {...form.register('phoneNumber')}
                  />
                </FieldGrid>
              </Panel>
              <Panel aria-label={roleTitle}>
                <PanelHead title={roleTitle} />
                <FieldGrid>
                  <FormSelect
                    control={form.control}
                    name="role"
                    label={t('form.role')}
                    disabled={isMe}
                    hint={
                      isMe
                        ? t(mayAddAdmin ? 'form.ownerRole' : 'form.adminRole')
                        : role === 'admin'
                          ? t('form.adminDepots')
                          : mayAddAdmin
                            ? undefined
                            : t('form.ownerAdds')
                    }
                    // Someone who stops being an admin gets no depots by accident.
                    onPick={(picked) => {
                      if (picked === 'admin') form.setValue('depots', []);
                    }}
                    options={[
                      { id: '', label: t('form.chooseRole') },
                      ...ROLES.filter((each) => each !== 'admin' || mayAddAdmin || isMe).map(
                        (each) => ({ id: each, label: t(roleKeys[each]) }),
                      ),
                    ]}
                  />
                  {hasDepots(role) && <DepotsField control={form.control} name="depots" />}
                </FieldGrid>
              </Panel>
            </>
          }
          right={
            <Panel aria-label={t('form.access')}>
              <PanelHead title={t('form.access')} note={role ? t(`about.${role}`) : undefined} />
              {role ? (
                <RoleAccess role={isMe ? me.role : role} />
              ) : (
                <EmptyPanel text={t('form.noRole')} />
              )}
            </Panel>
          }
        />
      </form>
      {user && !isMe && (
        <FormEnd>
          <RemoveUser
            user={user}
            onRemoved={() =>
              void navigate({
                from: '/users',
                to: '/users',
                search: (search) => ({ ...search, user: undefined }),
                replace: true,
                ignoreBlocker: true,
              })
            }
          />
        </FormEnd>
      )}
      <ConfirmPopup
        open={!!asking}
        title={
          makesAdmin
            ? t(user ? 'makeAdmin.title' : 'makeAdmin.inviteTitle', question)
            : t('loseAdmin.title', question)
        }
        text={makesAdmin ? t('makeAdmin.text') : t('loseAdmin.text', question)}
        yes={makesAdmin ? t(user ? 'makeAdmin.yes' : 'form.send') : t('loseAdmin.yes')}
        no={t('makeAdmin.no')}
        destructive={!makesAdmin}
        onYes={() => asking && void save(asking)}
        onNo={() => setAsking(null)}
      />
      {discardCheck}
    </div>
  );
}
