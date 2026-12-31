import { PASSWORD_MAX_LENGTH, PASSWORD_RULES } from '@tracker/types/password';
import { z } from 'zod';

/** The messages are keys of formProblems. */
export const newPasswordSchema = z
  .string()
  .max(PASSWORD_MAX_LENGTH, 'passwordWeak')
  .refine((password) => PASSWORD_RULES.every(({ test }) => test(password)), 'passwordWeak');
