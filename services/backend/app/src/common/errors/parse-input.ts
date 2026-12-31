import type { z } from 'zod';
import { toFieldErrors } from './field-errors';
import { ValidationFailedException } from './validation-failed.exception';

/** Reads a body or a query. Answers with the invalid fields when it does not fit. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const { data, error } = schema.safeParse(input);
  if (error) throw new ValidationFailedException(toFieldErrors(error));
  return data;
}
