import { z } from 'zod';

const params = z
  .record(z.string(), z.union([z.string(), z.number()]))
  .describe('Values for the text the frontend shows, such as the smallest allowed number.');

const fieldError = z
  .object({
    code: z.enum([
      'INVALID_FORMAT',
      'INVALID_INPUT',
      'INVALID_TYPE',
      'MAX_LENGTH',
      'MAX_VALUE',
      'MIN_LENGTH',
      'MIN_VALUE',
      'MISSING_NUMBER',
      'MISSING_SYMBOL',
      'PASSWORD_REUSED',
    ]),
    message: z.string(),
    params,
  })
  .meta({ id: 'FieldError' });

/** Documents ErrorResponse from @tracker/types. A type test keeps the two the same. */
export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z
        .union([
          z.enum([
            'VALIDATION_FAILED',
            'AUTH_UNAUTHENTICATED',
            'AUTH_INVALID_CREDENTIALS',
            'AUTH_ACCOUNT_LOCKED',
            'AUTH_INVALID_TOKEN',
            'AUTH_WRONG_PASSWORD',
            'AUTH_INVALID_CODE',
            'AUTH_CODE_EXPIRED',
            'NO_ACTIVE_COMPANY',
            'ROLE_NOT_ALLOWED',
            'DEPOT_NOT_ALLOWED',
            'OWNER_ONLY',
            'OWN_ACCESS_LOCKED',
            'USER_EMAIL_TAKEN',
            'INVITATION_NOT_VALID',
            'INVITATION_SIGN_IN_REQUIRED',
            'TRACKER_PHONE_TAKEN',
            'VEHICLE_HAS_TRACKER',
            'GPS_GATEWAY_UNAVAILABLE',
            'VEHICLE_NAME_TAKEN',
            'VEHICLE_PLATE_TAKEN',
            'DRIVER_PHONE_TAKEN',
            'DEPOT_NAME_TAKEN',
            'DEPOT_IN_USE',
            'DEPOT_REMOVED',
            'VEHICLE_HAS_DRIVER',
            'DRIVER_HAS_VEHICLE',
            'DRIVER_AWAY',
            'VEHICLE_IN_MAINTENANCE',
            'FILE_TOO_LARGE',
            'FILE_TYPE_NOT_ALLOWED',
            'STORAGE_UNAVAILABLE',
          ]),
          z.templateLiteral(['HTTP_', z.int()]),
        ])
        .describe('HTTP_<status> is for an error without its own code.'),
      message: z.string().describe('English, for logs and other API clients.'),
      params,
      fields: z
        .record(z.string(), z.array(fieldError))
        .optional()
        .describe(
          'Only with VALIDATION_FAILED. Keyed by the dotted path of the property. _root is the body as a whole.',
        ),
    }),
  })
  .meta({ id: 'ErrorResponse', description: 'The body of every error.' });
