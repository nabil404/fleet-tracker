import type { FieldErrors, FieldValues } from 'react-hook-form';

/** The message of the first error, in the order of the fields on the screen. */
export function firstError<T extends FieldValues>(
  errors: FieldErrors<T>,
  fields: (keyof T)[],
): string | undefined {
  const field = fields.find((name) => errors[name]);
  return field && (errors[field]?.message as string | undefined);
}
