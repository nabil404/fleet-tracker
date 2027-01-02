import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Line, Lines } from '@/components/panel';
import { Skeleton } from '@/components/ui/skeleton';
import { useSayLoading } from '@/hooks/page-loading';
import { barLength } from '@/lib/bar-length';

/**
 * Stands in for a whole page while it loads. The bars have the places and sizes of what is
 * coming, so nothing moves when it arrives. A screen reader gets one sentence instead.
 */
export function PageSkeleton({
  name,
  className,
  children,
}: {
  /** The name of the page. */
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  useSayLoading();
  return (
    <>
      <span role="status" className="sr-only">
        {t('loadingPage', { name })}
      </span>
      <div aria-hidden className={className}>
        {children}
      </div>
    </>
  );
}

/** The same box as PanelHead. */
export function PanelHeadSkeleton({ width }: { width: number }) {
  return (
    <div className="flex min-h-15 items-center p-4 wide:min-h-13 wide:px-5 wide:py-3">
      <Skeleton className="h-4" style={{ width }} />
    </div>
  );
}

/** Lines of a panel, with something at both ends. */
export function LinesSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Lines>
      {Array.from({ length: rows }, (_, row) => (
        <Line key={row}>
          <span className="flex h-5.5 min-w-0 items-center">
            <Skeleton style={{ width: barLength(110, row) }} />
          </span>
          <Skeleton style={{ width: barLength(80, row + 1) }} />
        </Line>
      ))}
    </Lines>
  );
}

/** A part of a page that loads on its own, while the rest is there. */
export function PartSkeleton({ className, children }: { className?: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <>
      <span role="status" className="sr-only">
        {t('loading')}
      </span>
      <div aria-hidden className={className}>
        {children}
      </div>
    </>
  );
}
