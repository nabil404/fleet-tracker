import { useId, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { cn } from 'cn';
import { ListFilterIcon, PlusIcon, SearchIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { MAX_SEARCH } from '@/lib/search-text';

/**
 * Tells <main> how much of it the toolbar covers. The height is not fixed: the filters can wrap,
 * and on a phone they open below the search.
 */
function shareHeight(toolbar: HTMLDivElement) {
  const main = toolbar.closest('main');
  const observer = new ResizeObserver(() =>
    main?.style.setProperty('--toolbar-height', `${toolbar.offsetHeight}px`),
  );
  observer.observe(toolbar);
  return () => {
    observer.disconnect();
    main?.style.removeProperty('--toolbar-height');
  };
}

/** The search, the filters and the add button above a list. They stay in view. */
export function ListToolbar({
  label,
  placeholder = label,
  text,
  filters,
  add,
  onSearch,
}: {
  label: string;
  placeholder?: string;
  /** What is in the search box. */
  text: string;
  /** On a phone they are behind a button. */
  filters?: ReactNode;
  add?: ReactNode;
  onSearch: (text: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const filtersId = useId();
  return (
    <div
      ref={shareHeight}
      className={cn(
        'sticky top-0 z-10 flex min-h-17 items-center gap-3 border-b bg-card px-4 py-3 wide:min-h-13 wide:rounded-xl wide:border wide:p-2 wide:bar-corners',
        filters && 'flex-wrap',
      )}
    >
      <InputGroup className={cn('flex-1 wide:max-w-85', filters && 'wide:min-w-50')}>
        <InputGroupAddon>
          <SearchIcon aria-hidden className="size-5" strokeWidth={1.75} />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          aria-label={label}
          placeholder={placeholder}
          maxLength={MAX_SEARCH}
          value={text}
          onChange={(event) => onSearch(event.target.value)}
        />
      </InputGroup>
      {filters && (
        <>
          <Button
            variant="secondary"
            size="icon"
            className="wide:hidden"
            aria-label={t('list.filters')}
            aria-expanded={open}
            aria-controls={filtersId}
            onClick={() => setOpen(!open)}
          >
            <ListFilterIcon aria-hidden className="size-5.5" strokeWidth={1.75} />
          </Button>
          <div
            id={filtersId}
            className={cn(
              'order-1 w-full flex-wrap gap-3 *:w-full wide:order-none wide:flex wide:w-auto wide:*:w-44',
              open ? 'flex' : 'hidden',
            )}
          >
            {filters}
          </div>
        </>
      )}
      {add}
    </div>
  );
}

/** Opens the form that adds to the list. On a phone it is only a plus. */
export function AddButton({
  to,
  label,
}: {
  to: '/trackers/new' | '/vehicles/new' | '/drivers/new' | '/depots/new' | '/users/new';
  label: string;
}) {
  return (
    <Button
      className="w-(--control-height) px-0 wide:ml-auto wide:w-auto wide:px-4"
      aria-label={label}
      asChild
    >
      <Link to={to} search={true}>
        <PlusIcon aria-hidden className="size-5" strokeWidth={1.75} />
        <span className="hidden wide:inline">{label}</span>
      </Link>
    </Button>
  );
}
