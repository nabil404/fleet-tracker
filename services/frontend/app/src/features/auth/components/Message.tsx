import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Problem } from '../lib/problems';

/** Shows a problem, or nothing when there is none. */
export function ProblemMessage({ problem }: { problem: Problem | undefined }) {
  const { t } = useTranslation('auth');
  if (!problem) return null;
  return (
    <Alert variant="destructive">
      <CircleAlertIcon strokeWidth={1.75} />
      <AlertTitle>{t(`problems.${problem.key}.title`)}</AlertTitle>
      <AlertDescription>{t(`problems.${problem.key}.text`, problem.values ?? {})}</AlertDescription>
    </Alert>
  );
}

export function SuccessMessage({ title }: { title: string }) {
  const { t } = useTranslation('auth');
  return (
    <Alert variant="success" role="status">
      <CircleCheckIcon strokeWidth={1.75} />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{t('openingFleet')}</AlertDescription>
    </Alert>
  );
}
