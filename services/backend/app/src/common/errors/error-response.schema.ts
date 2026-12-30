import { z } from 'zod';

const params = z
  .record(z.string(), z.union([z.string(), z.number()]))
  .describe('Values for the text the frontend shows, such as the smallest allowed number.');

const fieldError = z
  .object({
    code: z.enum([
      'INVALID_FORMAT',
      'INVALID_INPUT',
      'INVALID_TYPE',
      'MAX_LENGTH',
      'MAX_VALUE',
      'MIN_LENGTH',
      'MIN_VALUE',
    ]),
    message: z.string(),
    params,
  })
  .meta({ id: 'FieldError' });

/** Documents ErrorResponse from @tracker/types. A type test keeps the two the same. */
export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z
        .union([z.literal('VALIDATION_FAILED'), z.templateLiteral(['HTTP_', z.int()])])
        .describe('VALIDATION_FAILED, or HTTP_<status> for an error without its own code.'),
      message: z.string().describe('English, for logs and other API clients.'),
      params,
      fields: z
        .record(z.string(), z.array(fieldError))
        .optional()
        .describe(
          'Only with VALIDATION_FAILED. Keyed by the dotted path of the property. _root is the body as a whole.',
        ),
    }),
  })
  .meta({ id: 'ErrorResponse', description: 'The body of every error.' });
