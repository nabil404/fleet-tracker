import type { ComponentProps } from 'react';
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { SearchPicker } from './search-picker';

/** A SearchPicker as a field of a form. Its value is a Choice, or null. */
export function FormPicker<T extends FieldValues>({
  control,
  name,
  onPick,
  ...picker
}: Omit<ComponentProps<typeof SearchPicker>, 'value' | 'error' | 'ref' | 'onPick'> & {
  // The checked values can have a narrower type than the fields.
  control: Control<T, unknown, unknown>;
  name: Path<T>;
  onPick?: ComponentProps<typeof SearchPicker>['onPick'];
}) {
  const { field, fieldState } = useController({ control, name });
  return (
    <SearchPicker
      ref={field.ref}
      value={field.value}
      error={fieldState.error?.message}
      onPick={(choice) => {
        field.onChange(choice);
        onPick?.(choice);
      }}
      {...picker}
    />
  );
}
