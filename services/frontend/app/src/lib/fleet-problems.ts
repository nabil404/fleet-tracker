import type { ErrorCode, ErrorParams } from '@tracker/types/errors';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import i18n from '@/i18n';
import type { resources } from '@/i18n/resources';
import { ApiError } from './api-error';
import { depotInUseText } from './depot-in-use';
import { showFailed } from './toast';

type ProblemKey = keyof (typeof resources)['en']['common']['problems'];
type Texts = Partial<Record<ErrorCode, (params: ErrorParams) => string>>;

const say = (key: ProblemKey, values: ErrorParams = {}): string =>
  i18n.t(`common:problems.${key}`, values);

/** The message of a rule in a zod schema, such as `z.string().min(1, { error: problem('…') })`. */
export const problem = (key: ProblemKey) => (): string => say(key);

/** Refusals that are about one field of a form, with the short text under it. */
const fieldTexts: Texts = {
  TRACKER_PHONE_TAKEN: ({ vehicleName }) =>
    vehicleName === undefined
      ? say('trackerPhoneTaken')
      : say('trackerPhoneTakenBy', { vehicle: vehicleName }),
  DRIVER_PHONE_TAKEN: ({ driverName }) => say('takenBy', { name: driverName }),
  VEHICLE_PLATE_TAKEN: ({ vehicleName }) => say('takenBy', { name: vehicleName }),
  VEHICLE_NAME_TAKEN: problem('idTaken'),
  DEPOT_NAME_TAKEN: problem('depotNameTaken'),
  USER_EMAIL_TAKEN: ({ userName }) => say('takenBy', { name: userName }),
  AUTH_WRONG_PASSWORD: problem('wrongPassword'),
  AUTH_INVALID_CODE: problem('wrongCode'),
};
const fieldOf: Partial<Record<ErrorCode, string>> = {
  TRACKER_PHONE_TAKEN: 'phoneNumber',
  DRIVER_PHONE_TAKEN: 'phoneNumber',
  VEHICLE_PLATE_TAKEN: 'plate',
  VEHICLE_NAME_TAKEN: 'name',
  DEPOT_NAME_TAKEN: 'name',
  USER_EMAIL_TAKEN: 'email',
  AUTH_WRONG_PASSWORD: 'password',
  AUTH_INVALID_CODE: 'code',
};

/** Whole sentences, for a message that stands alone. */
const texts: Texts = {
  VEHICLE_HAS_TRACKER: problem('vehicleHasTracker'),
  GPS_GATEWAY_UNAVAILABLE: problem('gateway'),
  ROLE_NOT_ALLOWED: problem('notAllowed'),
  DEPOT_NOT_ALLOWED: problem('depotNotAllowed'),
  OWNER_ONLY: problem('ownerOnly'),
  OWN_ACCESS_LOCKED: problem('ownAccess'),
  USER_EMAIL_TAKEN: ({ userName }) => say('emailTakenNow', { user: userName }),
  AUTH_ACCOUNT_LOCKED: ({ retryAfterSeconds }) =>
    i18n.t('common:problems.tooManyPasswords', {
      count: Math.ceil(Number(retryAfterSeconds) / 60),
    }),
  VEHICLE_NAME_TAKEN: problem('nameTakenNow'),
  VEHICLE_PLATE_TAKEN: ({ vehicleName }) => say('plateTakenNow', { vehicle: vehicleName }),
  DRIVER_PHONE_TAKEN: ({ driverName }) => say('phoneTakenNow', { driver: driverName }),
  DEPOT_NAME_TAKEN: problem('depotNameTakenNow'),
  DEPOT_IN_USE: ({ vehicleCount, driverCount, memberCount }) =>
    depotInUseText({
      vehicleCount: Number(vehicleCount),
      driverCount: Number(driverCount),
      memberCount: Number(memberCount),
    }),
  DEPOT_REMOVED: ({ depotName }) => say('depotRemoved', { depot: depotName }),
  VEHICLE_HAS_DRIVER: ({ driverName }) => say('vehicleHasDriver', { driver: driverName }),
  DRIVER_HAS_VEHICLE: ({ vehicleName }) => say('driverHasVehicle', { vehicle: vehicleName }),
  DRIVER_AWAY: problem('driverAway'),
  VEHICLE_IN_MAINTENANCE: problem('inMaintenance'),
  FILE_TOO_LARGE: ({ maxBytes }) =>
    say('fileTooLarge', { size: Math.floor(Number(maxBytes) / 1024 / 1024) }),
  FILE_TYPE_NOT_ALLOWED: problem('fileType'),
  STORAGE_UNAVAILABLE: problem('storage'),
  HTTP_404: problem('gone'),
  HTTP_409: problem('changed'),
  HTTP_429: problem('tooMany'),
};

/** What to show for a failed request. It never shows the API's own message. */
export function problemText(error: Error): string {
  if (!(error instanceof ApiError)) return say('noConnection');
  const text = texts[error.code] ?? fieldTexts[error.code];
  return text ? text(error.params) : say('unknown');
}

export const showProblem = (error: Error): void => void showFailed(problemText(error));

/** Fields whose rule the API can refuse although the form accepts the value. */
const invalidTexts: Record<string, ProblemKey> = {
  phoneNumber: 'phoneInvalid',
  emergencyContact: 'phoneInvalid',
  nextServiceKm: 'serviceTooLow',
  email: 'emailInvalid',
  newPassword: 'passwordWeak',
};

function fieldProblems(error: Error): { field: string; text: string }[] {
  if (!(error instanceof ApiError)) return [];
  const field = fieldOf[error.code];
  if (field) return [{ field, text: fieldTexts[error.code]!(error.params) }];
  return Object.entries(error.fields).map(([name, errors]) => ({
    field: name,
    text: say(
      errors.some(({ code }) => code === 'PASSWORD_REUSED')
        ? 'passwordReused'
        : (invalidTexts[name] ?? 'invalid'),
    ),
  }));
}

/** Shows why a save failed: under the fields it is about, or in a message. */
export function showRefusal<T extends FieldValues>(
  error: Error,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
): void {
  const known = fieldProblems(error).flatMap(({ field, text }) => {
    const name = fields.find((each) => each === field);
    return name ? [{ name, text }] : [];
  });
  if (known.length === 0) return showProblem(error);
  known.forEach(({ name, text }, index) =>
    setError(name, { message: text }, { shouldFocus: index === 0 }),
  );
}
