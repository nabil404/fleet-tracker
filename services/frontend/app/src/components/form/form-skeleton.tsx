import type { ReactNode } from 'react';
import { cn } from 'cn';
import { useTranslation } from 'react-i18next';
import { barClass } from '@/components/bar';
import { PageSkeleton, PanelHeadSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { FieldGrid } from './text-field';

/** The same box as Breadcrumb. */
export function BreadcrumbSkeleton() {
  return (
    <div className="bg-card px-4 pt-2 wide:bg-transparent wide:p-0">
      <div className="flex h-6.5 items-center wide:h-5.5">
        <Skeleton className="w-40" />
      </div>
    </div>
  );
}

/** Stands in for a form until its record is there. `children` are the panels. */
export function FormSkeleton({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <PageSkeleton name={t('details.tabs')} className="flex flex-col wide:gap-3">
      <BreadcrumbSkeleton />
      <div className={barClass}>
        <Skeleton className="size-(--control-height)" />
        <span className="min-w-0 flex-1">
          <Skeleton className="h-4 w-42" />
        </span>
        <Skeleton className="h-(--control-height) w-18" />
      </div>
      {children}
    </PageSkeleton>
  );
}

/** A label and its field. `width` is the label's, in pixels. `hint` keeps room for the line below. */
export function FieldSkeleton({ width, hint = false }: { width: number; hint?: boolean }) {
  return (
    <div className={cn(hint && 'pb-6')}>
      <span className="flex h-6 items-start pt-0.75">
        <Skeleton style={{ width }} />
      </span>
      <Skeleton className="h-(--control-height)" />
    </div>
  );
}

/** A panel with a title and fields. Each number is the width of a title or a label, in pixels. */
export function FieldsSkeleton({
  title,
  fields,
  hintUnder,
  className,
}: {
  title: number;
  fields: number[];
  /** The field in `fields` that has a hint. */
  hintUnder?: number;
  className?: string;
}) {
  return (
    <Panel className={className}>
      <PanelHeadSkeleton width={title} />
      <FieldGrid>
        {fields.map((width) => (
          <FieldSkeleton key={width} width={width} hint={width === hintUnder} />
        ))}
      </FieldGrid>
    </Panel>
  );
}
