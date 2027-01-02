import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { isAdmin } from '@tracker/types/access';
import { useController, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FileButton } from '@/components/form/file-button';
import { TextField } from '@/components/form/text-field';
import { Initials } from '@/components/initials';
import { Button } from '@/components/ui/button';
import { useRefreshMe } from '@/features/auth';
import { useDiscard } from '@/hooks/use-discard-check';
import { usePhotoField } from '@/hooks/use-photo-field';
import { roleKeys } from '@/i18n/status-keys';
import { problemText, showRefusal } from '@/lib/fleet-problems';
import { changesOf } from '@/lib/form';
import { showDone, showFailed } from '@/lib/toast';
import { useProfile } from '../hooks/use-profile';
import {
  bodyOf,
  formOf,
  profileForm,
  REFUSED_FIELDS,
  type ProfileForm as Values,
} from '../lib/profile-form';
import { useSaveMyPhoto, useUpdateProfile } from '../queries';

export function ProfileForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(['settings', 'common']);
  const { me, depotLabel, depotNames } = useProfile();
  const update = useUpdateProfile();
  const savePhoto = useSaveMyPhoto();
  const refreshMe = useRefreshMe();
  // What the person saw when the form opened, or saved since.
  const [before, setBefore] = useState(() => formOf(me.user));
  const form = useForm({ resolver: zodResolver(profileForm), defaultValues: before });
  const { errors, isDirty, isSubmitting } = form.formState;
  const { field } = useController({ control: form.control, name: 'photo' });
  const { url, pick, remove } = usePhotoField(field.value, field.onChange, me.user.photoUrl);
  const { check, close } = useDiscard(isDirty, t('profile.unsaved'));

  const save = form.handleSubmit(async (values) => {
    const changes = changesOf(bodyOf(before), bodyOf(values));
    const changed = Object.keys(changes).length > 0;
    try {
      if (changed) await update.mutateAsync(changes);
    } catch (error) {
      showRefusal<Values>(error as Error, REFUSED_FIELDS, form.setError);
      return;
    }
    const { photo } = values;
    try {
      if (photo) await savePhoto.mutateAsync(photo);
    } catch (error) {
      const why = problemText(error as Error);
      showFailed(changed ? t('profile.photoFailed', { why }) : why);
      // The next Save sends only the photo again.
      const rest = { ...values, photo: null };
      setBefore(rest);
      form.reset(rest);
      form.setValue('photo', photo, { shouldDirty: true });
      if (changed) await refreshMe();
      return;
    }
    if (changed || photo) {
      // The page header shows their name and photo.
      await refreshMe();
      showDone(t('profile.saved'));
    }
    onClose();
  });

  return (
    <form noValidate onSubmit={save}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4 p-4 wide:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Initials name={me.user.name} photoUrl={url} size="size-18 panel-title" />
          <div className="min-w-0">
            <h2 className="panel-title">{t('profile.edit')}</h2>
            <p className="caption text-muted-foreground">{t('profile.photoIntro')}</p>
          </div>
        </div>
        <div className="flex w-full flex-wrap gap-3 *:flex-1 wide:ml-auto wide:w-auto wide:*:flex-none">
          <FileButton label={t('profile.photoLabel')} use="photo" onPick={pick}>
            {t(url ? 'profile.changePhoto' : 'profile.addPhoto')}
          </FileButton>
          {url && (
            <Button variant="secondary" onClick={remove}>
              {t('profile.removePhoto')}
            </Button>
          )}
        </div>
      </div>
      <div className="grid gap-4 border-t border-divider p-4 wide:grid-cols-2 wide:p-5 @min-[901px]:grid-cols-3">
        <TextField
          label={t('profile.name')}
          maxLength={100}
          autoComplete="name"
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t('profile.phoneOptional')}
          type="tel"
          autoComplete="tel"
          error={errors.phoneNumber?.message}
          {...form.register('phoneNumber')}
        />
        <TextField
          label={depotLabel}
          readOnly
          value={depotNames}
          hint={t(isAdmin(me.role) ? 'profile.adminDepots' : 'profile.askAdmin')}
        />
        <TextField
          label={t('profile.email')}
          type="email"
          readOnly
          value={me.user.email}
          hint={t('profile.emailLocked')}
        />
        <TextField
          label={t('profile.role')}
          readOnly
          value={t(roleKeys[me.role])}
          hint={t(
            me.role === 'owner'
              ? 'profile.ownerRole'
              : me.role === 'admin'
                ? 'profile.adminRole'
                : 'profile.askAdmin',
          )}
        />
      </div>
      <div className="flex gap-3 border-t border-divider px-4 py-3 *:flex-1 wide:justify-end wide:px-5 wide:*:flex-none">
        <Button variant="secondary" onClick={() => close(onClose)}>
          {t('common:form.cancel')}
        </Button>
        <Button type="submit" busy={isSubmitting}>
          {t(isSubmitting ? 'common:form.saving' : 'profile.save')}
        </Button>
      </div>
      {check}
    </form>
  );
}
