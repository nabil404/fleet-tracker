import type { FieldErrors, FieldValues } from 'react-hook-form';
import type { resources } from '@/i18n/resources';
import { ApiError } from '@/lib/api-error';
import { firstError } from '@/lib/form';

type ProblemKey = keyof (typeof resources)['en']['auth']['problems'];

/** Its title and text are under `problems` in auth.json. `values` fill in the text. */
export type Problem = { key: ProblemKey; values?: { count?: number; email?: string } };

/** The first problem a form finds itself. Zod schemas use the keys as their messages. */
export function formProblem<T extends FieldValues>(
  errors: FieldErrors<T>,
  fields: (keyof T)[],
): Problem | undefined {
  const key = firstError(errors, fields) as ProblemKey | undefined;
  return key && { key };
}

/** What to show for a failed request. */
export function requestProblem(error: Error | null): Problem | undefined {
  if (!error) return undefined;
  if (!(error instanceof ApiError)) return { key: 'noConnection' };
  switch (error.code) {
    case 'AUTH_INVALID_CREDENTIALS':
      return { key: 'invalidCredentials', values: { count: Number(error.params.triesLeft) } };
    case 'AUTH_INVALID_CODE':
      return { key: 'invalidCode' };
    case 'AUTH_CODE_EXPIRED':
      return { key: 'codeExpired' };
    case 'HTTP_429':
      return { key: 'tooManyTries' };
    case 'VALIDATION_FAILED': {
      const errors = [...(error.fields.password ?? []), ...(error.fields.newPassword ?? [])];
      if (errors.some(({ code }) => code === 'PASSWORD_REUSED')) return { key: 'passwordReused' };
      if (errors.length > 0) return { key: 'passwordWeak' };
      break;
    }
  }
  return { key: 'unknown' };
}
