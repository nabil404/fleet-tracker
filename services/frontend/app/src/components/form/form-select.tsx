import type { ComponentProps } from 'react';
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { SelectField } from './select-field';

/** A SelectField as a field of a form. */
export function FormSelect<T extends FieldValues>({
  control,
  name,
  onPick,
  ...select
}: Omit<ComponentProps<typeof SelectField>, 'value' | 'error' | 'ref' | 'onPick'> & {
  // The checked values can have a narrower type than the fields.
  control: Control<T, unknown, unknown>;
  name: Path<T>;
  onPick?: ComponentProps<typeof SelectField>['onPick'];
}) {
  const { field, fieldState } = useController({ control, name });
  return (
    <SelectField
      ref={field.ref}
      value={field.value}
      error={fieldState.error?.message}
      onPick={(id) => {
        field.onChange(id);
        onPick?.(id);
      }}
      {...select}
    />
  );
}
