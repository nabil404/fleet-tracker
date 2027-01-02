import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Initials } from '@/components/initials';
import { Button } from '@/components/ui/button';
import { roleKeys } from '@/i18n/status-keys';
import { ProfileForm } from '../components/ProfileForm';
import { useProfile } from '../hooks/use-profile';

export function ProfilePage() {
  const { t } = useTranslation(['settings', 'common']);
  const { me, depotLabel, depotNames } = useProfile();
  const [editing, setEditing] = useState(false);
  if (editing) return <ProfileForm onClose={() => setEditing(false)} />;

  const { name, email, phoneNumber, photoUrl } = me.user;
  const facts = [
    { label: t('profile.email'), value: email },
    { label: t('profile.phone'), value: phoneNumber ?? t('common:notAdded') },
    { label: depotLabel, value: depotNames },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4 p-4 wide:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Initials name={name} photoUrl={photoUrl} size="size-18 panel-title" />
          <div className="min-w-0">
            <h2 className="section-title wrap-anywhere">{name}</h2>
            <p className="body text-muted-foreground">{t(roleKeys[me.role])}</p>
          </div>
        </div>
        <Button
          variant="secondary"
          className="w-full wide:ml-auto wide:w-auto"
          onClick={() => setEditing(true)}
        >
          {t('profile.edit')}
        </Button>
      </div>
      <dl className="body">
        {facts.map(({ label, value }) => (
          <div key={label} className="flex gap-3 border-t border-divider px-4 py-3 wide:px-5">
            <dt className="w-21 shrink-0 text-muted-foreground wide:w-40">{label}</dt>
            <dd className="min-w-0 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
