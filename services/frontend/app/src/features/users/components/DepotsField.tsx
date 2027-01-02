import { XIcon } from 'lucide-react';
import { useController, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SearchPicker } from '@/components/form/search-picker';
import { Button } from '@/components/ui/button';
import { ALL_DEPOTS, allDepots, depotsQuery, type Choice } from '@/lib/choices';

/**
 * The depots that a person may change, as Choices: one or more, or only All Depots. Nothing is
 * chosen at first, so that nobody gets every depot by accident.
 */
export function DepotsField<T extends FieldValues>({
  control,
  name,
  isAdmin,
}: {
  control: Control<T, unknown, unknown>;
  name: Path<T>;
  /** An admin always has every depot. */
  isAdmin: boolean;
}) {
  const { t } = useTranslation('users');
  const { field, fieldState } = useController({ control, name });
  const chosen = isAdmin ? [allDepots()] : (field.value as Choice[]);
  const all = chosen.some(({ id }) => id === ALL_DEPOTS);
  const hint = isAdmin
    ? t('depots.admin')
    : all
      ? t('depots.all')
      : chosen.length > 0 && t('depots.some', { count: chosen.length });

  const pick = (choice: Choice | null) => {
    if (!choice) return;
    const others = chosen.filter(({ id }) => id !== ALL_DEPOTS);
    field.onChange(choice.id === ALL_DEPOTS ? [choice] : [...others, choice]);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <SearchPicker
        ref={field.ref}
        label={t('depots.label')}
        value={all ? allDepots() : null}
        none={t(chosen.length > 0 ? 'depots.add' : 'depots.choose')}
        also={[allDepots()]}
        disabled={isAdmin}
        error={fieldState.error?.message}
        hint={hint}
        query={(q) => ({
          ...depotsQuery(q),
          select: ({ choices, more }) => ({
            choices: choices.filter(({ id }) => !chosen.some((each) => each.id === id)),
            more,
          }),
        })}
        onPick={pick}
      />
      {!all && chosen.length > 0 && (
        <ul aria-label={t('depots.label')} className="flex flex-wrap gap-2">
          {chosen.map(({ id, label }) => (
            <li
              key={id}
              className="body flex min-w-0 items-center gap-1 rounded-md border border-input bg-secondary pl-3"
            >
              <span className="min-w-0 truncate">{label}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                className="max-wide:size-11"
                aria-label={t('depots.remove', { depot: label })}
                onClick={() => field.onChange(chosen.filter((each) => each.id !== id))}
              >
                <XIcon aria-hidden strokeWidth={1.75} />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
