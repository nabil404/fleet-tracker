import type { FieldErrors as FormErrors, FieldValues } from 'react-hook-form';
import { ApiError } from '@/lib/api';

export type Problem = { title: string; text: string };

/** Problems a form finds itself. Zod schemas use the keys as their messages. */
export const formProblems = {
  email: { title: 'Email Not Valid', text: 'Enter an address like name@company.com' },
  passwordMissing: { title: 'Password Missing', text: 'Enter your password to sign in' },
  passwordWeak: { title: 'Password Too Weak', text: 'Meet all three rules under the password' },
  passwordsDiffer: {
    title: 'Passwords Do Not Match',
    text: 'Type the same password in both fields',
  },
  nameMissing: { title: 'Name Missing', text: 'Enter your full name' },
  terms: { title: 'Terms Not Accepted', text: 'Tick the box to join the fleet' },
} satisfies Record<string, Problem>;

/** The first problem in the order of the fields on the screen. */
export function formProblem<T extends FieldValues>(
  errors: FormErrors<T>,
  fields: (keyof T)[],
): Problem | undefined {
  const field = fields.find((name) => errors[name]);
  return field && formProblems[errors[field]?.message as keyof typeof formProblems];
}

/** What to show for a failed request. */
export function requestProblem(error: Error | null): Problem | undefined {
  if (!error) return undefined;
  if (!(error instanceof ApiError)) {
    return { title: 'No Connection', text: 'Check your internet connection and try again' };
  }
  switch (error.code) {
    case 'AUTH_INVALID_CREDENTIALS': {
      const { triesLeft } = error.params;
      const tries = triesLeft === 1 ? '1 try' : `${triesLeft} tries`;
      return { title: 'Password Incorrect', text: `${tries} left before this account locks` };
    }
    case 'AUTH_INVALID_CODE':
      return { title: 'Code Incorrect', text: 'Check the code and try again' };
    case 'AUTH_CODE_EXPIRED':
      return { title: 'Sign-In Expired', text: 'Go back to sign in and enter your password again' };
    case 'HTTP_429':
      return { title: 'Too Many Tries', text: 'Wait 10 seconds and try again' };
    case 'VALIDATION_FAILED': {
      const errors = [...(error.fields.password ?? []), ...(error.fields.newPassword ?? [])];
      if (errors.some(({ code }) => code === 'PASSWORD_REUSED')) {
        return { title: 'Password Used Before', text: 'Choose one you have not used here' };
      }
      if (errors.length > 0) return formProblems.passwordWeak;
      break;
    }
  }
  return { title: 'Something Went Wrong', text: 'Try again in a few minutes' };
}
