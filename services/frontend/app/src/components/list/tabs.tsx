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
        small ? 'px-3.5 pb-2' : 'gap-1 p-2',
      )}
    >
      {tabs.map(({ id, name, count }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === current}
          onClick={() => onPick(id)}
          className={cn(
            'flex h-(--control-height) shrink-0 items-center gap-2 rounded-md font-medium whitespace-nowrap text-muted-foreground -outline-offset-2 outline-ring hover:bg-accent hover:text-foreground focus-visible:outline-2',
            'aria-pressed:bg-accent aria-pressed:text-foreground aria-pressed:shadow-[inset_0_-2px_0_var(--brand)]',
            small ? 'caption px-1.5' : 'ui-label px-3',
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
