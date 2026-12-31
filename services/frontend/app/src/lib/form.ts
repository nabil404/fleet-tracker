import type { FieldErrors, FieldValues } from 'react-hook-form';

/** The message of the first error, in the order of the fields on the screen. */
export function firstError<T extends FieldValues>(
  errors: FieldErrors<T>,
  fields: (keyof T)[],
): string | undefined {
  const field = fields.find((name) => errors[name]);
  return field && (errors[field]?.message as string | undefined);
}

/**
 * The fields of a request that differ from the record. An edit sends only these, so that it does
 * not undo what someone else changed in the meantime.
 */
export function changesOf<T extends object>(before: T, after: T): Partial<T> {
  const changed = Object.entries(after).filter(
    ([name, value]) => JSON.stringify(value) !== JSON.stringify(before[name as keyof T]),
  );
  return Object.fromEntries(changed) as Partial<T>;
}
