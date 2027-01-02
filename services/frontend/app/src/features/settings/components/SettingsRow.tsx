import type { ReactNode } from 'react';

/** One setting: its name, a note, and at the end what to do with it. */
export function SettingsRow({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-16.25 flex-wrap items-center justify-between gap-3 border-t border-divider px-4 py-3 wide:flex-nowrap wide:px-5">
      <div className="min-w-0 flex-1">
        <h3 className="row-title">{title}</h3>
        {note && <p className="caption text-muted-foreground">{note}</p>}
      </div>
      {children}
    </div>
  );
}

/** The padding and width of a form that opens under a row. */
export const underRow = 'flex flex-col gap-4 px-4 pt-1 pb-4 wide:max-w-110 wide:px-5 wide:pb-5';
/** Its buttons share the width of a phone. */
export const underRowButtons = 'flex flex-wrap gap-3 *:flex-1 wide:*:flex-none';
