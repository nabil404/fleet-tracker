import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { MultiPicker } from '@/components/form/search-picker';
import { ALL_DEPOTS, allDepots, depotsQuery, toggled, type Choice } from '@/lib/choices';

const isAll = ({ id }: Choice) => id === ALL_DEPOTS;

/**
 * The depots that a person may change, as Choices: one or more, or only All Depots. Nothing is
 * chosen at first, so that nobody gets every depot by accident.
 */
export function DepotsField<T extends FieldValues>({
  control,
  name,
}: {
  control: Control<T, unknown, unknown>;
  name: Path<T>;
}) {
  const { t } = useTranslation('users');
  const { field, fieldState } = useController({ control, name });
  const picked = field.value as Choice[];
  const hint = picked.some(isAll)
    ? t('depots.all')
    : picked.length > 0 && t('depots.some', { count: picked.length });

  const pick = (choice: Choice | null) => {
    if (!choice) return;
    const others = picked.filter((each) => isAll(each) === isAll(choice));
    field.onChange(toggled(others, choice));
  };

  return (
    <MultiPicker
      ref={field.ref}
      label={t('depots.label')}
      none={t('depots.choose')}
      picked={picked}
      text={picked.map(({ label }) => label).join(', ')}
      also={[allDepots()]}
      error={fieldState.error?.message}
      hint={hint}
      query={depotsQuery}
      onPick={pick}
    />
  );
}
