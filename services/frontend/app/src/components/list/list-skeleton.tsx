import { useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { cn } from 'cn';
import { barClass } from '@/components/bar';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { barLength } from '@/lib/bar-length';
import { DetailsPanelSkeleton } from './details-skeleton';
import { ListTable, type ListShape } from './list-table';
import { ListWithDetails } from './list-with-details';
import { Card, Cards } from './rows';

const TAB_WIDTHS = [34, 102, 52, 108, 54, 110];
const ROWS = 10;

const Photo = ({ size }: { size: string }) => <Skeleton className={cn('rounded-full', size)} />;

/** The same box as ListToolbar. */
export function ToolbarSkeleton({ filters = 0, add }: { filters?: number; add: boolean }) {
  return (
    <div className={barClass}>
      <Skeleton className="h-(--control-height) min-w-0 flex-1 wide:max-w-85" />
      {filters > 0 && (
        <>
          <Skeleton className="size-(--control-height) wide:hidden" />
          <div className="hidden gap-3 wide:flex">
            {Array.from({ length: filters }, (_, index) => (
              <Skeleton key={index} className="h-(--control-height) w-44 shrink" />
            ))}
          </div>
        </>
      )}
      {add && <Skeleton className="size-(--control-height) wide:ml-auto wide:w-33" />}
    </div>
  );
}

export function TabsSkeleton({ count }: { count: number }) {
  return (
    <div className="flex overflow-hidden rounded-t-[11px] border-b">
      {TAB_WIDTHS.slice(0, count).map((width, index) => (
        <span
          key={width}
          className={cn(
            'flex h-12 shrink-0 items-center px-4',
            index === 0 && 'bg-tab-selected shadow-[inset_0_-3px_0_var(--brand)]',
          )}
        >
          <Skeleton style={{ width }} />
        </span>
      ))}
    </div>
  );
}

/** One page of a list: its headings with bars for the rows. */
export function ListPanelSkeleton<Id extends string>({
  head,
  shape,
  rows = ROWS,
  heading,
}: {
  head: ReactNode;
  shape: ListShape<Id>;
  rows?: number;
  heading: (id: Id) => string;
}) {
  const places = Array.from({ length: rows }, (_, row) => row);
  return (
    <Panel>
      {head}
      <ListTable shape={shape} heading={heading}>
        {places.map((row) => (
          <TableRow key={row}>
            {shape.columns.map(({ id, bar, photo, extra }, column) => (
              <TableCell key={id} className={cn(extra && '@max-[921px]:hidden')}>
                <span className="flex items-center gap-2">
                  {photo && <Photo size={photo} />}
                  <Skeleton className="shrink" style={{ width: barLength(bar, row + column * 2) }} />
                </span>
              </TableCell>
            ))}
          </TableRow>
        ))}
      </ListTable>
      <Cards>
        {places.map((row) => (
          <Card key={row}>
            {shape.card.map(({ height, start, end, photo }, line) => (
              <div key={line} className={height}>
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {photo && <Photo size={photo} />}
                  <Skeleton className="shrink" style={{ width: barLength(start, row + line) }} />
                </span>
                {end && <Skeleton style={{ width: end }} />}
              </div>
            ))}
          </Card>
        ))}
      </Cards>
      <div className="border-t border-divider">
        <div className="flex min-h-14 items-center justify-between gap-4 py-2 pr-3 pl-4 wide:pl-5">
          <Skeleton className="w-38 shrink" />
          <Skeleton className="h-11 w-33 wide:h-(--control-height)" />
        </div>
      </div>
    </Panel>
  );
}

/** Stands in for a list page until its first rows are there. */
export function ListSkeleton<Id extends string>({
  name,
  filters,
  add,
  tabs,
  opens,
  ...panel
}: {
  name: string;
  /** How many filters are in the toolbar. */
  filters?: number;
  add: boolean;
  /** How many tabs are above the rows. */
  tabs: number;
  /** The key of the open row in the address. */
  opens: 'vehicle' | 'driver' | 'tracker' | 'user';
  shape: ListShape<Id>;
  heading: (id: Id) => string;
}) {
  const open = useSearch({ strict: false, select: (search) => !!search[opens] });
  return (
    <PageSkeleton name={name} className="@container flex flex-1 flex-col wide:gap-3">
      <ToolbarSkeleton filters={filters} add={add} />
      <ListWithDetails
        openId={undefined}
        list={<ListPanelSkeleton head={<TabsSkeleton count={tabs} />} {...panel} />}
        details={open && <DetailsPanelSkeleton />}
      />
    </PageSkeleton>
  );
}
