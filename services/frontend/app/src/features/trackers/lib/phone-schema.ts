import { z } from 'zod';

/** The API has the same rule. The messages are keys under `problems` in trackers.json. */
export const phoneSchema = z.object({
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'phoneMissing')
    .max(30, 'phoneInvalid')
    .regex(/^\+?(?:[ ().-]*\d){3,20}$/, 'phoneInvalid'),
});
