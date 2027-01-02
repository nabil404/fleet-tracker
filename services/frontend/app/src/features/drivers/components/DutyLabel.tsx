import type { DriverDuty } from '@tracker/types/drivers';
import { useTranslation } from 'react-i18next';
import { StatusLabel } from '@/components/status-label';
import type { Tone } from '@/lib/tone';

const tones: Record<DriverDuty, Tone> = {
  onTheRoad: 'success',
  free: 'muted',
  onLeave: 'warning',
  absent: 'danger',
};

export function DutyLabel({ duty, className }: { duty: DriverDuty; className?: string }) {
  const { t } = useTranslation('drivers');
  return (
    <StatusLabel tone={tones[duty]} className={className}>
      {t(`duty.${duty}`)}
    </StatusLabel>
  );
}
