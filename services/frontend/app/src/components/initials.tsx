import { cn } from 'cn';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/lib/format';

/** Stands in for a person's photo. It has no text for a screen reader, because the name is beside it. */
export function Initials({
  name,
  size = 'size-9 text-[13px]',
  className,
}: {
  name: string;
  /** Classes for the circle and its letters. */
  size?: string;
  className?: string;
}) {
  return (
    <Avatar aria-hidden className={size}>
      <AvatarFallback
        className={cn('border bg-accent text-[length:inherit] text-foreground', className)}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
