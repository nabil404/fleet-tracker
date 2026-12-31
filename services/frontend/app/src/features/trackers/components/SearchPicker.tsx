import { useId, useState } from 'react';
import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { cn } from 'cn';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Field, FieldLabel } from '@/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounced } from '../hooks/use-debounced';
import { problemText } from '../lib/tracker-text';
import type { Choice, Choices } from '../queries';

/** The longest search the API takes. */
const MAX_SEARCH = 100;
/** Stands for `none` in the list. */
const NONE = 'none';

const keyOf = (choice: Choice | null) => choice?.id ?? NONE;

/** A field that picks one thing from a list too long to load at once. The API does the search. */
export function SearchPicker({
  label,
  value,
  none,
  canPickNone = false,
  disabled,
  query,
  onPick,
}: {
  label: string;
  value: Choice | null;
  /** Shown while nothing is picked. */
  none: string;
  /** Also offers `none` in the list. */
  canPickNone?: boolean;
  disabled?: boolean;
  query: (q: string) => UseQueryOptions<Choices, Error, Choices, string[]>;
  onPick: (choice: Choice | null) => void;
}) {
  const { t } = useTranslation('trackers');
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
    <CommandItem key={keyOf(choice)} value={keyOf(choice)} onSelect={() => pick(choice)}>
      <CheckIcon aria-hidden className={cn(choice?.id !== value?.id && 'invisible')} />
      <span className={cn('min-w-0 wrap-anywhere', !choice && 'text-muted-foreground')}>
        {choice?.label ?? none}
      </span>
    </CommandItem>
  );
  // What is picked now is not free, so the API does not list it.
  const found = data?.choices.filter((choice) => choice.id !== value?.id) ?? [];
  const listed = [...(!q && canPickNone ? [null] : []), ...(!q && value ? [value] : []), ...found];
  const keys = listed.map(keyOf);
  const note = error
    ? problemText(error)
    : !data
      ? t('loading')
      : found.length === 0
        ? t('picker.none')
        : data.more && t('picker.more');

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="body flex h-(--control-height) items-center justify-between gap-2 rounded-md border border-input bg-secondary px-3 text-left outline-offset-2 outline-ring focus-visible:outline-2 disabled:opacity-40"
          >
            <span className="truncate">{value?.label ?? none}</span>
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
    </Field>
  );
}
