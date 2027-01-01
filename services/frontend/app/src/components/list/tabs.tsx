import { cn } from 'cn';

/** Buttons that choose what a panel shows. */
export function Tabs<T extends string>({
  label,
  tabs,
  current,
  small = false,
  onPick,
}: {
  label: string;
  tabs: { id: T; name: string; count?: number }[];
  current: T;
  small?: boolean;
  onPick: (id: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex overflow-x-auto [scrollbar-width:none]',
        // The corners of the panel (radius-xl), inside its border.
        small ? 'border-t' : 'rounded-t-[11px] border-b',
      )}
    >
      {tabs.map(({ id, name, count }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === current}
          onClick={() => onPick(id)}
          className={cn(
            'flex h-12 shrink-0 items-center gap-2 font-medium whitespace-nowrap text-muted-foreground -outline-offset-2 outline-ring hover:bg-accent hover:text-foreground focus-visible:outline-2',
            'aria-pressed:bg-tab-selected aria-pressed:text-foreground aria-pressed:shadow-[inset_0_-3px_0_var(--brand)]',
            small ? 'caption grow justify-center px-1.5' : 'ui-label px-4',
          )}
        >
          {/* The space is for screen readers. */}
          {name}{' '}
          {count !== undefined && <span className="text-foreground">{count}</span>}
        </button>
      ))}
    </div>
  );
}
