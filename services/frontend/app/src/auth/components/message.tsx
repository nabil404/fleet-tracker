import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { Problem } from '../problems';

/** Shows a problem, or nothing when there is none. */
export function ProblemMessage({ problem }: { problem: Problem | undefined }) {
  if (!problem) return null;
  return (
    <Alert variant="destructive">
      <CircleAlertIcon strokeWidth={1.75} />
      <AlertTitle>{problem.title}</AlertTitle>
      <AlertDescription>{problem.text}</AlertDescription>
    </Alert>
  );
}

export function SuccessMessage({ title }: { title: string }) {
  return (
    <Alert variant="success" role="status">
      <CircleCheckIcon strokeWidth={1.75} />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>Opening your fleet</AlertDescription>
    </Alert>
  );
}
