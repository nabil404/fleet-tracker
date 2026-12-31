import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from 'cn';

/**
 * A list with the details of one row beside it. With less room they float over the list, and on
 * a phone they are above it.
 */
export function ListWithDetails({
  picked,
  list,
  details,
}: {
  /** The id of the row that the person opened. Without it the details opened by themselves. */
  picked: string | undefined;
  list: ReactNode;
  /** Undefined while no row is open. */
  details: ReactNode | undefined;
}) {
  const box = useRef<HTMLDivElement>(null);
  // On a phone the details can open out of view.
  useEffect(() => {
    if (picked) box.current?.scrollIntoView({ block: 'nearest' });
  }, [picked]);
  return (
    <div
      className={cn(
        'flex flex-col gap-3 p-3 wide:grid wide:grid-cols-1 wide:items-start wide:p-0',
        details && '@min-[1291px]:grid-cols-[minmax(0,1fr)_320px]',
      )}
    >
      {list}
      <div
        ref={box}
        className={cn(
          'order-first scroll-mt-3 wide:sticky wide:top-0 wide:z-10 wide:col-start-1 wide:row-start-1 wide:w-85 wide:justify-self-end @min-[1291px]:col-start-2 @min-[1291px]:block @min-[1291px]:w-auto @min-[1291px]:justify-self-stretch',
          // There it would cover a list that the person has not used yet.
          !picked && 'hidden wide:hidden',
        )}
      >
        {details}
      </div>
    </div>
  );
}
