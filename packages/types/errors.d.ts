/** An error without its own code uses `HTTP_<status>`. Renaming a code is a breaking change. */
export type ErrorCode = 'VALIDATION_FAILED' | `HTTP_${number}`;

export type FieldErrorCode =
  | 'INVALID_FORMAT'
  | 'INVALID_INPUT'
  | 'INVALID_TYPE'
  | 'MAX_LENGTH'
  | 'MAX_VALUE'
  | 'MIN_LENGTH'
  | 'MIN_VALUE';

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
