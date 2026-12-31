import type { TrackerStatus } from '@tracker/types/trackers';
import { useTranslation } from 'react-i18next';
import { StatusLabel } from '@/components/status-label';
import type { Tone } from '@/lib/tone';

const tones: Record<TrackerStatus, Tone> = {
  connected: 'success',
  waiting: 'warning',
  offline: 'danger',
  faulty: 'danger',
};

export function TrackerStatusLabel({
  status,
  className,
}: {
  status: TrackerStatus;
  className?: string;
}) {
  const { t } = useTranslation('trackers');
  return (
    <StatusLabel tone={tones[status]} className={className}>
      {t(`status.${status}`)}
    </StatusLabel>
  );
}
