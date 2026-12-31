import type { TrackerStatus } from '@tracker/types/trackers';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';

const tones: Record<TrackerStatus, { text: string; dot: string }> = {
  connected: { text: 'text-success-ink', dot: 'bg-success' },
  waiting: { text: 'text-warning-ink', dot: 'bg-warning' },
  offline: { text: 'text-destructive', dot: 'bg-danger' },
  faulty: { text: 'text-destructive', dot: 'bg-danger' },
};

export function StatusLabel({ status, className }: { status: TrackerStatus; className?: string }) {
  const { t } = useTranslation('trackers');
  const { text, dot } = tones[status];
  return (
    <span
      className={cn('inline-flex items-center gap-2 font-medium whitespace-nowrap', text, className)}
    >
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot)} />
      {t(`status.${status}`)}
    </span>
  );
}
