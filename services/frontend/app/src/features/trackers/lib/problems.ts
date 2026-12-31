import type { resources } from '@/i18n/resources';
import { ApiError } from '@/lib/api-error';

type ProblemKey = keyof (typeof resources)['en']['trackers']['problems'];

/** Its text is under `problems` in trackers.json. `values` fill in the text. */
export type Problem = { key: ProblemKey; values?: { vehicle?: string } };

/** What to show for a failed request. */
export function requestProblem(error: Error): Problem {
  if (!(error instanceof ApiError)) return { key: 'noConnection' };
  switch (error.code) {
    case 'VEHICLE_HAS_TRACKER':
      return { key: 'vehicleTaken' };
    case 'GPS_GATEWAY_UNAVAILABLE':
      return { key: 'gateway' };
    case 'ROLE_NOT_ALLOWED':
      return { key: 'notAllowed' };
    case 'HTTP_404':
      return { key: 'gone' };
    case 'HTTP_409':
      return { key: 'changed' };
    case 'HTTP_429':
      return { key: 'tooMany' };
  }
  return phoneProblem(error) ?? { key: 'unknown' };
}

/** A problem that belongs under the phone number field. */
export function phoneProblem(error: Error | null): Problem | undefined {
  if (!(error instanceof ApiError)) return undefined;
  if (error.code === 'TRACKER_PHONE_TAKEN') {
    const { vehicleName } = error.params;
    return vehicleName === undefined
      ? { key: 'phoneTaken' }
      : { key: 'phoneTakenByVehicle', values: { vehicle: String(vehicleName) } };
  }
  return error.fields.phoneNumber ? { key: 'phoneInvalid' } : undefined;
}

/** A problem the form finds itself. phoneSchema uses the keys as its messages. */
export const formProblem = (error: { message?: string } | undefined): Problem | undefined =>
  error?.message ? { key: error.message as ProblemKey } : undefined;
