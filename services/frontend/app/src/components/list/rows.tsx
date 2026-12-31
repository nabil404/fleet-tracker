import type { ComponentProps, ReactNode } from 'react';
import { cn } from 'cn';
import { TableRow } from '@/components/ui/table';

/** What the table and the cards of a list get. */
export type RowsProps<T> = {
  rows: T[];
  /** The id of the row whose details are open. */
  openId: string | undefined;
  /** The details opened by themselves, which happens only on a wide screen. */
  auto: boolean;
  onOpen: (id: string) => void;
};

/** Covers the whole row, so a click anywhere opens the details. */
export function OpenButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'block max-w-full truncate text-left outline-none after:absolute after:inset-0 after:-outline-offset-2 after:outline-ring focus-visible:after:outline-2',
        className ?? 'ui-label',
      )}
      {...props}
    />
  );
}

export function PickRow({ open, auto, children }: { open: boolean; auto: boolean; children: ReactNode }) {
  return (
    <TableRow
      data-state={!open ? undefined : auto ? 'auto' : 'selected'}
      className="relative hover:bg-accent @min-[1291px]:data-[state=auto]:bg-accent"
    >
      {children}
    </TableRow>
  );
}

/** The same rows on a phone. */
export function Cards({ children }: { children: ReactNode }) {
  return <ul className="wide:hidden">{children}</ul>;
}

/** Each child is one line, with its parts at both ends. */
export function Card({ children }: { children: ReactNode }) {
  return (
    <li className="relative flex flex-col gap-2 border-t border-divider p-4 *:flex *:min-w-0 *:items-center *:justify-between *:gap-3">
      {children}
    </li>
  );
}
