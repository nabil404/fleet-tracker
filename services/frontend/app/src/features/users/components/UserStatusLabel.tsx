import type { UserStatus } from '@tracker/types/users';
import { useTranslation } from 'react-i18next';
import { StatusLabel } from '@/components/status-label';
import type { Tone } from '@/lib/tone';

const tones: Record<UserStatus, Tone> = {
  active: 'success',
  invited: 'warning',
  inviteExpired: 'accent',
  suspended: 'danger',
};

export function UserStatusLabel({ status, className }: { status: UserStatus; className?: string }) {
  const { t } = useTranslation('users');
  return (
    <StatusLabel tone={tones[status]} className={className}>
      {t(`status.${status}`)}
    </StatusLabel>
  );
}
