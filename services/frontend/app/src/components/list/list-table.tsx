import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export type Column<Id extends string = string> = {
  id: Id;
  /** Its part of the table, as a class. */
  width: string;
  /** The longest bar in it while the list loads, in pixels. */
  bar: number;
  /** The size of the round photo before the text, as a class. */
  photo?: string;
  /** Goes away in a narrow table. Its cells need the class as well. */
  extra?: boolean;
};

/** One line of a card on a phone, while the list loads. The bars are at its ends, in pixels. */
export type CardLine = { height: string; start: number; end?: number; photo?: string };

/** How a list looks without its rows, so that the list and its skeleton cannot differ. */
export type ListShape<Id extends string = string> = {
  /** The least width of the table, as a class. */
  tableClass: string;
  columns: readonly Column<Id>[];
  card: readonly CardLine[];
};

/** The table of a list, with its headings. A phone shows cards in its place. */
export function ListTable<Id extends string>({
  shape: { tableClass, columns },
  heading,
  children,
}: {
  shape: ListShape<Id>;
  heading: (id: Id) => string;
  children: ReactNode;
}) {
  return (
    <div className="@container hidden overflow-hidden wide:block">
      <Table className={tableClass}>
        <TableHeader>
          <TableRow>
            {columns.map(({ id, width, extra }) => (
              <TableHead key={id} className={cn(width, extra && '@max-[921px]:hidden')}>
                {heading(id)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}
