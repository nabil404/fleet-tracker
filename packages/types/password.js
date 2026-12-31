export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const PASSWORD_RULES = [
  { code: 'MIN_LENGTH', test: (password) => password.length >= PASSWORD_MIN_LENGTH },
  { code: 'MISSING_NUMBER', test: (password) => /\d/.test(password) },
  { code: 'MISSING_SYMBOL', test: (password) => /[^A-Za-z0-9]/.test(password) },
];
