import { cn } from 'cn';

/** A driver's photo, or a silhouette. It has no text, because it is beside the name. */
export function DriverPhoto({ url, className }: { url: string | null; className?: string }) {
  const box = cn('size-6 shrink-0 rounded-full', className);
  if (url) return <img src={url} alt="" className={cn(box, 'object-cover')} />;
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={box}>
      <rect width="48" height="48" className="fill-border" />
      <path
        d="M16 19a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M8 45c1-9 7-14 16-14s15 5 16 14v3H8z"
        className="fill-muted-foreground"
      />
    </svg>
  );
}
