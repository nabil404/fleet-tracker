export type PasswordRuleCode = 'MIN_LENGTH' | 'MISSING_NUMBER' | 'MISSING_SYMBOL';

export const PASSWORD_MIN_LENGTH: number;
export const PASSWORD_MAX_LENGTH: number;

/** What a new password must meet. The API enforces these and the forms show them. */
export const PASSWORD_RULES: readonly {
  code: PasswordRuleCode;
  test: (password: string) => boolean;
}[];
