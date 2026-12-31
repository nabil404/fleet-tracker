import { z } from 'zod';
import { problem } from './fleet-problems';

const LONGEST = 30;
const DIGITS = /^\+?(?:[ ().-]*\d){3,20}$/;

/** The address that calls a number. */
export const callLink = (phoneNumber: string): string => `tel:${phoneNumber.replace(/[^\d+]/g, '')}`;

/** The API has the same rule. */
export const phoneNumberSchema = z
  .string()
  .trim()
  .min(1, { error: problem('phoneMissing') })
  .max(LONGEST, { error: problem('phoneInvalid') })
  .regex(DIGITS, { error: problem('phoneInvalid') });

/** May be empty. */
export const optionalPhoneSchema = z
  .string()
  .trim()
  .refine((value) => value === '' || (value.length <= LONGEST && DIGITS.test(value)), {
    error: problem('phoneInvalid'),
  });
