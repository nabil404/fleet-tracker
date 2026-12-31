import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from 'cn';

/** A list with the details of one row beside it, or above it where there is little room. */
export function ListWithDetails({
  openId,
  list,
  details,
}: {
  /** The id of the row that the person opened. */
  openId: string | undefined;
  list: ReactNode;
  /** Undefined while no row is open. */
  details: ReactNode | undefined;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Above the list, the details can open out of view.
  useEffect(() => {
    if (openId) box.current?.scrollIntoView({ block: 'nearest' });
  }, [openId]);
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-start gap-3 p-3 wide:p-0',
        details && 'beside:grid-cols-[minmax(0,1fr)_320px]',
      )}
    >
      {list}
      {details && (
        <div
          ref={box}
          className="order-first scroll-mt-3 beside:sticky beside:top-[calc(var(--toolbar-height)+12px)] beside:order-none"
        >
          {details}
        </div>
      )}
    </div>
  );
}
