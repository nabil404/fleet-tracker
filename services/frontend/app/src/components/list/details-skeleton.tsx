import { LinesSkeleton, PartSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';

/** What names the row at the top of its details. */
export function DetailsHeadSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-2 py-1.5">
      <Skeleton className="h-5 w-38" />
      <Skeleton className="w-28" />
      <Skeleton className="w-20" />
    </div>
  );
}

/** The tabs of the details, and what is under them. */
function Body() {
  return (
    <>
      <div className="flex h-12 items-center justify-around border-t">
        <Skeleton className="w-14" />
        <Skeleton className="w-14" />
      </div>
      <LinesSkeleton rows={10} />
    </>
  );
}

/** In the panel of a row's details, when the list does not have the row. */
export function DetailsSkeleton() {
  return (
    <PartSkeleton>
      <Body />
    </PartSkeleton>
  );
}

/** The whole panel, for the skeleton of a page. */
export function DetailsPanelSkeleton() {
  return (
    <Panel>
      <div className="px-5 pt-5 pb-3">
        <DetailsHeadSkeleton />
      </div>
      <Body />
    </Panel>
  );
}
