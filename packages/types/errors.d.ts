/** An error without its own code uses `HTTP_<status>`. Renaming a code is a breaking change. */
export type ErrorCode =
  | 'VALIDATION_FAILED'
  /** There is no session, or it has ended. */
  | 'AUTH_UNAUTHENTICATED'
  /** Has `triesLeft` in `params`. */
  | 'AUTH_INVALID_CREDENTIALS'
  /** Has `retryAfterSeconds` in `params`. */
  | 'AUTH_ACCOUNT_LOCKED'
  /** A reset link that is wrong, used or out of date. */
  | 'AUTH_INVALID_TOKEN'
  | 'AUTH_WRONG_PASSWORD'
  /** The authenticator or recovery code is wrong. */
  | 'AUTH_INVALID_CODE'
  /** The time for entering a two-step code is over. Sign in again. */
  | 'AUTH_CODE_EXPIRED'
  /** The person belongs to no company, or was removed from it. */
  | 'NO_ACTIVE_COMPANY'
  /** The person's role in the company does not allow this. */
  | 'ROLE_NOT_ALLOWED'
  /** The person may only change their own depots, and this belongs to another one or to none. */
  | 'DEPOT_NOT_ALLOWED'
  /** Only the owner may add, change, suspend or remove a fleet admin, and nobody the owner. */
  | 'OWNER_ONLY'
  /** Nobody may change their own role or depots, or suspend or remove themselves. */
  | 'OWN_ACCESS_LOCKED'
  /** Someone in the company, or with an invitation to it, has this email. Has `userName` in `params`. */
  | 'USER_EMAIL_TAKEN'
  /** An invitation that is wrong, used, cancelled or out of date. */
  | 'INVITATION_NOT_VALID'
  /** The invited email has an account, so its owner must sign in to accept. */
  | 'INVITATION_SIGN_IN_REQUIRED'
  /** Another tracker has this phone number. Has `vehicleName` in `params` when it is on one. */
  | 'TRACKER_PHONE_TAKEN'
  /** A vehicle has one tracker at a time. */
  | 'VEHICLE_HAS_TRACKER'
  /** The GPS gateway did not accept a new tracker number. Nothing was saved. */
  | 'GPS_GATEWAY_UNAVAILABLE'
  /** Another vehicle in the company has this ID. */
  | 'VEHICLE_NAME_TAKEN'
  /** Has the other vehicle's `vehicleName` in `params`. */
  | 'VEHICLE_PLATE_TAKEN'
  /** Has the other driver's `driverName` in `params`. */
  | 'DRIVER_PHONE_TAKEN'
  | 'DEPOT_NAME_TAKEN'
  /**
   * Vehicles, drivers or people belong to it. Has `vehicleCount`, `driverCount` and
   * `memberCount` in `params`. The last one includes open invitations.
   */
  | 'DEPOT_IN_USE'
  /** The depot of a removed vehicle, driver or user was removed too. Has `depotName` in `params`. */
  | 'DEPOT_REMOVED'
  /** The vehicle has another driver on this shift. Has `driverName` in `params`. */
  | 'VEHICLE_HAS_DRIVER'
  /** A driver has one vehicle and shift at a time. Has `vehicleName` in `params`. */
  | 'DRIVER_HAS_VEHICLE'
  /** The driver is on leave or absent. */
  | 'DRIVER_AWAY'
  | 'VEHICLE_IN_MAINTENANCE'
  /** Has `maxBytes` in `params`. */
  | 'FILE_TOO_LARGE'
  | 'FILE_TYPE_NOT_ALLOWED'
  /** The file storage did not answer. Nothing was saved. */
  | 'STORAGE_UNAVAILABLE'
  | `HTTP_${number}`;

export type FieldErrorCode =
  | 'INVALID_FORMAT'
  | 'INVALID_INPUT'
  | 'INVALID_TYPE'
  | 'MAX_LENGTH'
  | 'MAX_VALUE'
  | 'MIN_LENGTH'
  | 'MIN_VALUE'
  | 'MISSING_NUMBER'
  | 'MISSING_SYMBOL'
  /** A password this account used before. */
  | 'PASSWORD_REUSED';

/** Values for the text the frontend shows, such as `{ min: 12 }`. */
export type ErrorParams = Record<string, string | number>;

export type FieldError = {
  code: FieldErrorCode;
  message: string;
  params: ErrorParams;
};

/** Keyed by the dotted path of the property. `_root` is the body as a whole. */
export type FieldErrors = Record<string, FieldError[]>;

/** The body of every error response from the REST API. */
export type ErrorResponse = {
  error: {
    code: ErrorCode;
    /** English, for logs and other API clients. The frontend chooses its text from `code`. */
    message: string;
    params: ErrorParams;
    /** Only with `VALIDATION_FAILED`. */
    fields?: FieldErrors;
  };
};
