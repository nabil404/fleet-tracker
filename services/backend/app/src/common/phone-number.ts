import { z } from 'zod';

export const phoneNumberSchema = z
  .string()
  .trim()
  .max(30)
  .regex(/^\+?(?:[ ().-]*\d){3,20}$/)
  .describe('3 to 20 digits. Spaces, dots, hyphens and brackets are allowed.');
