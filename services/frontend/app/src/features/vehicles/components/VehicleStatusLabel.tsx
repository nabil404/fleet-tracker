import type { VehicleStatus } from '@tracker/types/vehicles';
import { useTranslation } from 'react-i18next';
import { StatusLabel } from '@/components/status-label';
import type { Tone } from '@/lib/tone';

const tones: Record<VehicleStatus, Tone> = {
  active: 'success',
  idle: 'warning',
  parked: 'muted',
  notConnected: 'muted',
  inMaintenance: 'accent',
  offline: 'danger',
};

export function VehicleStatusLabel({
  status,
  className,
}: {
  status: VehicleStatus;
  className?: string;
}) {
  const { t } = useTranslation('vehicles');
  return (
    <StatusLabel tone={tones[status]} className={className}>
      {t(`status.${status}`)}
    </StatusLabel>
  );
}
