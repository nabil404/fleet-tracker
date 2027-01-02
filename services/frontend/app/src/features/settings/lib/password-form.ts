import { PASSWORD_MAX_LENGTH, PASSWORD_RULES } from '@tracker/types/password';
import { z } from 'zod';
import i18n from '@/i18n';
import { problem } from '@/lib/fleet-problems';

/** For the input of a password. The API refuses a longer one. */
export const passwordInput = { maxLength: PASSWORD_MAX_LENGTH };

export const currentPassword = z
  .string()
  .min(1, { error: () => i18n.t('settings:security.currentMissing') });

export const passwordForm = z
  .object({
    password: currentPassword,
    newPassword: z
      .string()
      .refine((password) => PASSWORD_RULES.every(({ test }) => test(password)), {
        error: problem('passwordWeak'),
      }),
    repeated: z.string(),
  })
  .refine(({ newPassword, repeated }) => newPassword === repeated, {
    path: ['repeated'],
    error: () => i18n.t('settings:security.different'),
  });
export type PasswordForm = z.infer<typeof passwordForm>;
