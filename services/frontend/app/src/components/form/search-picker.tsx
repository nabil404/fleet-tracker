import { useId, useState, type ReactNode, type Ref } from 'react';
import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { cn } from 'cn';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { dropdownField } from '@/components/ui/dropdown';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounced } from '@/hooks/use-debounced';
import type { Choice, Choices } from '@/lib/choices';
import { problemText } from '@/lib/fleet-problems';

/** The longest search the API takes. */
const MAX_SEARCH = 100;
/** Stands for `none` in the list. */
const NONE = 'none';

const keyOf = (choice: Choice | null) => choice?.id ?? NONE;

type PickerProps = {
  label: string;
  /** Only for a screen reader, when `none` says enough. */
  hideLabel?: boolean;
  /** Shown while nothing is picked. */
  none: string;
  /** Also offers `none` in the list. */
  canPickNone?: boolean;
  /** Offered before the person searches, although the API would leave them out. */
  also?: Choice[];
  disabled?: boolean;
  /** What is wrong with the value, under the field. */
  error?: string;
  hint?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
  query: (q: string) => UseQueryOptions<Choices, Error, Choices, string[]>;
  onPick: (choice: Choice | null) => void;
};

/** A field that picks one thing from a list too long to load at once. The API does the search. */
export function SearchPicker({ value, ...field }: PickerProps & { value: Choice | null }) {
  return <Picker {...field} picked={value ? [value] : []} text={value?.label} />;
}

/**
 * The same for several things, with checkboxes. The list stays open. `onPick` gets what was
 * clicked, picked or not, or null for `none`.
 */
export function MultiPicker(
  field: PickerProps & {
    picked: Choice[];
    /** Ticks `none` too, when picking all of them means the same. */
    allPicked?: boolean;
    /** What the closed field says about them. Without it, `none`. */
    text: string | undefined;
    onClose?: () => void;
  },
) {
  return <Picker {...field} many />;
}

function Picker({
  label,
  hideLabel = false,
  picked,
  many = false,
  allPicked = false,
  text: pickedText,
  none,
  canPickNone = false,
  also = [],
  disabled,
  error: wrong,
  hint,
  ref,
  query,
  onPick,
  onClose,
}: PickerProps & {
  picked: Choice[];
  many?: boolean;
  allPicked?: boolean;
  text: string | undefined;
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [highlighted, setHighlighted] = useState('');
  const q = useDebounced(text.trim());
  const { data, error } = useQuery({ ...query(q), enabled: open });

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setText('');
    // Enter must change nothing until the person moves or types.
    setHighlighted(keyOf(picked[0] ?? null));
    if (!next) onClose?.();
  };
  const isPicked = (choice: Choice | null) =>
    choice ? picked.some(({ id }) => id === choice.id) : allPicked || picked.length === 0;
  const pick = (choice: Choice | null) => {
    if (!many) changeOpen(false);
    if (many || !isPicked(choice)) onPick(choice);
  };
  const item = (choice: Choice | null) => (
    <CommandItem
      key={keyOf(choice)}
      value={keyOf(choice)}
      disabled={choice?.disabled}
      aria-checked={many ? isPicked(choice) : undefined}
      onSelect={() => pick(choice)}
    >
      {many && <TickBox ticked={isPicked(choice)} />}
      {choice?.photoUrl !== undefined && <DriverPhoto url={choice.photoUrl} />}
      <span className={cn('min-w-0 flex-1 wrap-anywhere', isPicked(choice) && 'font-medium')}>
        {choice?.label ?? none}
        {choice?.note && ` (${choice.note})`}
      </span>
      {!many && isPicked(choice) && (
        <CheckIcon aria-hidden className="size-4.5 text-(--link)" strokeWidth={1.75} />
      )}
    </CommandItem>
  );
  // What is picked now is not free, so the API does not list it. With checkboxes only what the
  // API left out goes on top, so that a row stays where it was clicked.
  const offered = new Set([...also, ...(data?.choices ?? [])].map(keyOf));
  const onTop = many ? picked.filter(({ id }) => data && !offered.has(id)) : picked;
  const first = q ? [] : [...(canPickNone ? [null] : []), ...onTop, ...also];
  const taken = new Set([...(many ? [] : picked), ...first].map(keyOf));
  const found = data?.choices.filter((choice) => !taken.has(choice.id)) ?? [];
  const listed = [...first, ...found];
  const keys = listed.filter((choice) => !choice?.disabled).map(keyOf);
  const photoUrl = many ? undefined : picked[0]?.photoUrl;
  const note = error
    ? problemText(error)
    : !data
      ? t('loading')
      : found.length === 0
        ? t('picker.none')
        : data.more && t('picker.more');

  return (
    <Field data-invalid={!!wrong}>
      <FieldLabel htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <button
            ref={ref}
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-invalid={!!wrong}
            aria-describedby={`${id}-problem ${id}-hint`}
            title={
              picked.length > 1 && !allPicked
                ? picked.map((choice) => choice.label).join(', ')
                : undefined
            }
            disabled={disabled}
            className={dropdownField}
          >
            {photoUrl !== undefined && <DriverPhoto url={photoUrl} className="-ml-1" />}
            <span className="min-w-0 flex-1 truncate">{pickedText || none}</span>
            <ChevronDownIcon
              aria-hidden
              className="size-4.5 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-65 p-0">
          <Command
            shouldFilter={false}
            label={label}
            // A search can take away what was highlighted. Then it is the first one found.
            value={keys.includes(highlighted) ? highlighted : (keys[0] ?? '')}
            onValueChange={setHighlighted}
          >
            <CommandInput
              value={text}
              maxLength={MAX_SEARCH}
              onValueChange={setText}
              placeholder={t('picker.search')}
            />
            <CommandList
              aria-multiselectable={many || undefined}
              // A click leaves the focus in the search box, for the next choice.
              onMouseDown={(event) => many && event.preventDefault()}
            >
              {listed.map(item)}
            </CommandList>
            {note && (
              <p role="status" className="caption border-t border-divider px-3 py-2 text-muted-foreground">
                {note}
              </p>
            )}
          </Command>
        </PopoverContent>
      </Popover>
      {wrong && <FieldError id={`${id}-problem`}>{wrong}</FieldError>}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  );
}

/** Only the look. The row is what a click or a screen reader finds. */
function TickBox({ ticked }: { ticked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-[3px] border',
        ticked ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground',
      )}
    >
      {ticked && <CheckIcon className="size-3.5" strokeWidth={3} />}
    </span>
  );
}
