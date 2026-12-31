import { useId, useState, type ReactNode, type Ref } from 'react';
import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { cn } from 'cn';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DriverPhoto } from '@/components/driver-photo';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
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

/** A field that picks one thing from a list too long to load at once. The API does the search. */
export function SearchPicker({
  label,
  hideLabel = false,
  value,
  none,
  canPickNone = false,
  also = [],
  disabled,
  error: wrong,
  hint,
  ref,
  query,
  onPick,
}: {
  label: string;
  /** Only for a screen reader, when `none` says enough. */
  hideLabel?: boolean;
  value: Choice | null;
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
    setHighlighted(keyOf(value));
  };
  const pick = (choice: Choice | null) => {
    changeOpen(false);
    if (choice?.id !== value?.id) onPick(choice);
  };
  const item = (choice: Choice | null) => (
    <CommandItem
      key={keyOf(choice)}
      value={keyOf(choice)}
      disabled={choice?.disabled}
      onSelect={() => pick(choice)}
    >
      <CheckIcon aria-hidden className={cn(choice?.id !== value?.id && 'invisible')} />
      {choice?.photoUrl !== undefined && <DriverPhoto url={choice.photoUrl} />}
      <span className={cn('min-w-0 wrap-anywhere', !choice && 'text-muted-foreground')}>
        {choice?.label ?? none}
        {choice?.note && ` (${choice.note})`}
      </span>
    </CommandItem>
  );
  // What is picked now is not free, so the API does not list it.
  const first = q ? [] : [...(canPickNone ? [null] : []), ...(value ? [value] : []), ...also];
  const taken = new Set([keyOf(value), ...first.map(keyOf)]);
  const found = data?.choices.filter((choice) => !taken.has(choice.id)) ?? [];
  const listed = [...first, ...found];
  const keys = listed.filter((choice) => !choice?.disabled).map(keyOf);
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
            disabled={disabled}
            className="body flex h-(--control-height) items-center justify-between gap-2 rounded-md border border-input bg-secondary px-3 text-left outline-offset-2 outline-ring focus-visible:outline-2 disabled:opacity-40 aria-invalid:border-destructive"
          >
            {value?.photoUrl !== undefined && <DriverPhoto url={value.photoUrl} className="-ml-1" />}
            <span className="min-w-0 flex-1 truncate">{value?.label ?? none}</span>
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
            <CommandList>{listed.map(item)}</CommandList>
            {note && (
              <p role="status" className="caption border-t px-3 py-2 text-muted-foreground">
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
