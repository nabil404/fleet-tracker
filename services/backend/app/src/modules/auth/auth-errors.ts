import type { ErrorCode, ErrorResponse, FieldErrors } from '@tracker/types/errors';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@tracker/types/password';

/** How long five wrong passwords or two-step codes lock an account. */
export const LOCK_S = 15 * 60;

type ErrorBody = ErrorResponse['error'];

/** The parts of a Better Auth error that this reads. */
type AuthError = { statusCode: number; body?: { code?: unknown; message?: unknown } };

const codes: Record<string, ErrorCode> = {
  INVALID_EMAIL_OR_PASSWORD: 'AUTH_INVALID_CREDENTIALS',
  INVALID_TOKEN: 'AUTH_INVALID_TOKEN',
  // POST /two-factor/* without a password. The hook in auth.config.ts checks the others.
  INVALID_PASSWORD: 'AUTH_WRONG_PASSWORD',
  INVALID_CODE: 'AUTH_INVALID_CODE',
  INVALID_BACKUP_CODE: 'AUTH_INVALID_CODE',
  INVALID_TWO_FACTOR_COOKIE: 'AUTH_CODE_EXPIRED',
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: 'AUTH_CODE_EXPIRED',
};

/** Gives an error from Better Auth, which bypasses ErrorEnvelopeFilter, the same body. */
export function toAuthErrorBody({ statusCode, body }: AuthError): ErrorBody {
  const message = typeof body?.message === 'string' ? body.message : `Failed with ${statusCode}`;
  const code = typeof body?.code === 'string' ? body.code : '';

  switch (code) {
    case 'PASSWORD_TOO_SHORT':
      return invalid({
        newPassword: [{ code: 'MIN_LENGTH', message, params: { min: PASSWORD_MIN_LENGTH } }],
      });
    case 'PASSWORD_TOO_LONG':
      return invalid({
        newPassword: [{ code: 'MAX_LENGTH', message, params: { max: PASSWORD_MAX_LENGTH } }],
      });
    case 'INVALID_EMAIL':
      return invalid({ email: [{ code: 'INVALID_FORMAT', message, params: { format: 'email' } }] });
    case 'ACCOUNT_TEMPORARILY_LOCKED':
      // Too many wrong two-step codes. Better Auth does not say how much time is left.
      return { code: 'AUTH_ACCOUNT_LOCKED', message, params: { retryAfterSeconds: LOCK_S } };
    case 'VALIDATION_ERROR':
      return invalid(fieldsFrom(message));
  }
  const own = codes[code] ?? (statusCode === 401 ? 'AUTH_UNAUTHENTICATED' : undefined);
  return { code: own ?? `HTTP_${statusCode}`, message, params: {} };
}

export const invalid = (fields: FieldErrors): ErrorBody => ({
  code: 'VALIDATION_FAILED',
  message: 'Validation failed',
  params: {},
  fields,
});

/** Better Auth only keeps the text `[body.email] Invalid input; [body.name] Required`. */
function fieldsFrom(message: string): FieldErrors {
  const fields: FieldErrors = {};
  for (const part of message.split('; ')) {
    const [, field = '_root', text = part] =
      /^\[(?:body|query)(?:\.([^\]]+))?\]\s*(.*)$/.exec(part) ?? [];
    (fields[field] ??= []).push({ code: 'INVALID_INPUT', message: text, params: {} });
  }
  return fields;
}
